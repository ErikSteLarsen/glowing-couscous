import type { Block } from './generated/prisma/client.ts';
import { STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { prisma } from './prisma.ts';
import type { CatalogLineage } from './catalog-lineage.ts';
import { workoutCatalog } from './workout-catalog/index.ts';
import { findCatalogWorkout } from './workout-catalog/query.ts';
import { createHash } from 'node:crypto';
import {
  normalizeSessionEditorDraft,
  createSessionEditorBlockData,
  serializeSessionEditorDraft,
  validateSessionEditorDraft,
  workoutBlockOptions,
} from './session-editor.ts';
import { creatorSessionDraft, parseCreatorTree, serializeCreatorTree } from './workout-creator/tree.ts';

type WorkoutLibraryDeps = {
  db?: typeof prisma;
};

/** Saved workout templates, excluding independent ride copies. */
export function ownedWorkoutWhere(ownerId: number) {
  return {
    athleteId: ownerId,
    date: null,
    source: { not: STARTED_WORKOUT_SOURCE },
  };
}

function normalizeWorkoutDraft(input: unknown) {
  const draft = normalizeSessionEditorDraft(input);

  if (draft.scheduledDate !== null) {
    return { draft, error: 'Saved workouts don’t have a date.' };
  }

  return { draft, error: validateSessionEditorDraft(draft) };
}

export function createWorkoutLibraryService({ db = prisma }: WorkoutLibraryDeps = {}) {
  return {
    async listForOwner(ownerId: number) {
      return db.session.findMany({
        where: ownedWorkoutWhere(ownerId),
        // Cards and draft fingerprints use the canonical blocks. Only the editor needs the creator tree.
        omit: { structureJson: true },
        include: { blocks: { orderBy: { sortOrder: 'asc' } } },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
      });
    },

    async getForOwner(ownerId: number, sessionId: number) {
      return db.session.findFirst({
        where: { id: sessionId, ...ownedWorkoutWhere(ownerId) },
        include: { blocks: { orderBy: { sortOrder: 'asc' } } },
      });
    },

    async saveForOwner(ownerId: number, input: unknown, sessionId?: number, lineage?: CatalogLineage) {
      const safety = input && typeof input === 'object' ? input as { requestKey?: unknown; expectedUpdatedAt?: unknown; catalogWorkoutSlug?: unknown; structureJson?: unknown; title?: unknown; summary?: unknown; sportMetrics?: { ftp?: unknown; thresholdHr?: unknown } | null } : {};
      if (safety.requestKey !== undefined && (typeof safety.requestKey !== 'string' || !/^[a-zA-Z0-9-]{16,80}$/.test(safety.requestKey))) return { ok: false as const, error: 'Something went wrong. Reload the page and try again.', status: 400 };
      if (safety.expectedUpdatedAt !== undefined && (typeof safety.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(safety.expectedUpdatedAt)))) return { ok: false as const, error: 'Something went wrong. Reload the page and try again.', status: 400 };
      let normalized = normalizeWorkoutDraft(input);
      let structureJson: string | null = null;
      if (safety.structureJson !== undefined) {
        const tree = parseCreatorTree(safety.structureJson);
        if (!tree) return { ok: false as const, error: 'This workout structure could not be read.', status: 400 };
        const creator = {
          title: typeof safety.title === 'string' ? safety.title : '',
          summary: typeof safety.summary === 'string' ? safety.summary : '',
          items: tree.items, auto: tree.auto,
        };
        try {
          const draft = creatorSessionDraft(creator);
          normalized = { draft, error: validateSessionEditorDraft(draft) };
          structureJson = serializeCreatorTree(creator);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
          return { ok: false as const, error: 'This workout has too many blocks.', status: 400 };
        }
      }
      if (normalized.error) {
        return { ok: false as const, error: normalized.error, status: 400 };
      }

      const draft = normalized.draft;
      const serialized = serializeSessionEditorDraft(draft);
      const existing = sessionId
        ? await db.session.findFirst({
            where: { id: sessionId, ...ownedWorkoutWhere(ownerId) },
            select: { id: true, updatedAt: true, activity: { select: { id: true } } },
          })
        : null;

      if (sessionId && !existing) {
        return { ok: false as const, error: 'Workout not found.', status: 404 };
      }

      if (existing?.activity) {
        return { ok: false as const, error: 'Workouts marked as done can’t be edited here.', status: 409 };
      }
      if (existing && typeof safety.expectedUpdatedAt === 'string' && existing.updatedAt.getTime() !== Date.parse(safety.expectedUpdatedAt)) return { ok: false as const, error: 'This workout was changed in another tab or window. Reload the page, or restore your changes as a new workout.', status: 409 };

      const data = {
        athleteId: ownerId,
        date: null,
        timeLabel: null,
        title: serialized.title,
        summary: serialized.summary,
        status: 'planned',
        source: 'athlete-library',
        adjusted: false,
        blocks: { create: createSessionEditorBlockData(serialized.blocks) },
        ...(structureJson !== null || sessionId ? { structureJson } : {}),
      };

      if (!sessionId) {
        const catalogWorkout = typeof safety.catalogWorkoutSlug === 'string'
          ? findCatalogWorkout(workoutCatalog, safety.catalogWorkoutSlug)
          : null;
        const createData = { ...data, ...(lineage ?? (catalogWorkout ? { catalogWorkoutSlug: catalogWorkout.slug } : {})) };
        if (typeof safety.requestKey === 'string') {
          const identity = { userId: ownerId, owner: 'athlete', requestKey: safety.requestKey };
          // Old clients can retry a draft whose receipt included its FTP and threshold HR.
          const { athleteId, date, timeLabel, title, summary, ...content } = createData;
          const receiptPayload = {
            athleteId, planId: null, date, timeLabel, templateId: null, sport: 'BIKING', title, summary,
            sportMetricsJson: '{"ftp":null,"thresholdHr":null}', ...content,
          };
          const hash = (payload: typeof receiptPayload) => createHash('sha256').update(JSON.stringify(payload)).digest('hex');
          const payloadHash = hash(receiptPayload);
          const legacyMetrics = structureJson === null ? safety.sportMetrics : null;
          const legacyHash = () => {
            const legacyNumber = (value: unknown) => {
              if (value === null || value === undefined || value === '') return null;
              try {
                const parsed = Number(value);
                return Number.isFinite(parsed) ? parsed : null;
              } catch {
                return null;
              }
            };
            return hash({
              ...receiptPayload,
              sportMetricsJson: JSON.stringify({
                ftp: legacyNumber(legacyMetrics?.ftp),
                thresholdHr: legacyNumber(legacyMetrics?.thresholdHr),
              }),
            });
          };
          const replay = async () => {
            const prior = await db.workoutSaveRequest.findUnique({ where: { userId_owner_requestKey: identity } });
            if (!prior || (prior.payloadHash !== payloadHash && prior.payloadHash !== legacyHash()) || prior.sessionId === null) return { ok: false as const, error: 'TempoBuilder couldn’t confirm your earlier save. Keep your changes and save again.', status: 409 };
            const saved = await db.session.findFirst({ where: { id: prior.sessionId, ...ownedWorkoutWhere(ownerId) }, select: { id: true, updatedAt: true } });
            return saved ? { ok: true as const, sessionId: saved.id, updatedAt: saved.updatedAt.toISOString() } : { ok: false as const, error: 'The workout you saved earlier was deleted.', status: 409 };
          };
          if (await db.workoutSaveRequest.findUnique({ where: { userId_owner_requestKey: identity } })) return replay();
          try {
            return await db.$transaction(async (tx) => {
              const request = await tx.workoutSaveRequest.create({ data: { ...identity, payloadHash } });
              const created = await tx.session.create({ data: createData, select: { id: true, updatedAt: true } });
              await tx.workoutSaveRequest.update({ where: { id: request.id }, data: { sessionId: created.id } });
              return { ok: true as const, sessionId: created.id, updatedAt: created.updatedAt.toISOString() };
            });
          } catch (error) {
            if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return replay();
            throw error;
          }
        }
        const created = await db.session.create({ data: createData });
        return { ok: true as const, sessionId: created.id };
      }

      if (existing && typeof safety.expectedUpdatedAt === 'string') {
        return db.$transaction(async (tx) => {
          const updatedAt = new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1));
          const claimed = await tx.session.updateMany({ where: { id: sessionId, ...ownedWorkoutWhere(ownerId), updatedAt: existing.updatedAt, activity: { is: null } }, data: { updatedAt } });
          if (claimed.count !== 1) return { ok: false as const, error: 'This workout changed while you were saving. Keep your changes and reload the page.', status: 409 };
          await tx.block.deleteMany({ where: { sessionId } });
          await tx.session.update({ where: { id: sessionId }, data: { ...data, updatedAt } });
          return { ok: true as const, sessionId, updatedAt: updatedAt.toISOString() };
        });
      }

      await db.$transaction([
        db.block.deleteMany({ where: { sessionId } }),
        db.session.update({ where: { id: sessionId }, data }),
      ]);
      return { ok: true as const, sessionId };
    },

    async deleteForOwner(ownerId: number, sessionId: number) {
      const existing = await db.session.findFirst({
        where: { id: sessionId, ...ownedWorkoutWhere(ownerId) },
        select: { id: true, activity: { select: { id: true } } },
      });

      if (!existing) return { ok: false as const, error: 'Workout not found.', status: 404 };
      if (existing.activity) return { ok: false as const, error: 'Workouts marked as done can’t be deleted.', status: 409 };

      await db.session.delete({ where: { id: sessionId } });
      return { ok: true as const, sessionId };
    },
  };
}

export const workoutLibraryService = createWorkoutLibraryService();

export function sourceBlockCreateData(blocks: Block[]) {
  return blocks.map((block) => ({
    kind: block.kind,
    zone: block.zone,
    durationSec: block.durationSec,
    reps: block.reps,
    targetType: block.targetType,
    targetMode: block.targetMode ?? 'absolute',
    targetReference: block.targetReference ?? null,
    targetLow: block.targetLow,
    targetHigh: block.targetHigh,
    targetLowDecimal: block.targetLowDecimal ?? (block.targetLow === null ? null : String(block.targetLow)),
    targetHighDecimal: block.targetHighDecimal ?? (block.targetHigh === null ? null : String(block.targetHigh)),
    ...workoutBlockOptions(block),
    note: block.note,
    skipped: block.skipped ?? false,
    sortOrder: block.sortOrder,
  }));
}
