import { parseTemplateRoutine, expandTemplateRoutine, validateRoutineDates, routineSlots, choicesForWeek, validateWeeklyChoices, type WeeklyChoices } from './template-routine.ts';
import { createHash, randomBytes } from 'node:crypto';

import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { catalogLineageOf, type CatalogLineage } from './catalog-lineage.ts';
import { catalogWorkoutToSourceEntry } from './workout-catalog/session.ts';
import { getBuiltInPlan } from './plan-catalog/index.ts';
import { selectPlanWorkouts } from './plan-catalog/selection.ts';
import { isPlacementDate, MAX_PLACEMENTS_PER_REQUEST, validateWeekRange } from './template-period.ts';
import { endOfWeek, format, isValid, parseISO, startOfWeek } from 'date-fns';

import { prisma } from './prisma.ts';
import { parseCalendarDay } from './calendar-navigation.ts';
import { parsePlannedTime } from './planned-time.ts';
import {
  normalizeSessionEditorDraft,
  createSessionEditorBlockData,
  serializeSessionEditorDraft,
  validateSessionEditorDraft,
} from './session-editor.ts';

/** One option id for every week, or one per week. */
const choicesSchema = z.record(z.string().max(160), z.union([z.string().max(160), z.array(z.string().max(160)).max(52)]));
const planSelectionSchema = z.object({
  sourceId: z.string().min(1).max(80),
  version: z.number().int().positive(),
  choices: choicesSchema,
});

const BUILT_IN_PLAN_SOURCE = 'athlete-plan-catalog';
const UNDO_LIFETIME_MS = 15 * 60 * 1000;
const WORKOUT_CHANGED_ERROR = 'This workout has changed. Reload the page and try again.';
const UNDO_UNAVAILABLE = { ok: false as const, error: 'It’s too late to undo this removal.', status: 410 };

type AthletePlannerDeps = {
  db?: typeof prisma;
};

type SessionSaveTransaction = Pick<Prisma.TransactionClient, 'plan' | 'session' | 'template'>;

export function createAthletePlannerService({ db = prisma }: AthletePlannerDeps = {}) {
  return {
    async placeSource(athleteId: number, input: unknown) {
      const record = asRecord(input);
      const sourceKind = record.sourceKind;
      const builtIn = sourceKind === 'built-in-plan';
      if (!builtIn && sourceKind !== 'workout' && sourceKind !== 'template') {
        return { ok: false as const, error: 'Choose a workout or training plan.', status: 400 };
      }
      const sourceId = record.sourceId;
      const planSelection = builtIn ? planSelectionSchema.safeParse(record) : null;
      if (planSelection && !planSelection.success) {
        return { ok: false as const, error: 'Choose a valid training plan and its workout options.', status: 400 };
      }
      if (!builtIn && (typeof sourceId !== 'number' || !Number.isSafeInteger(sourceId) || sourceId <= 0)) {
        return { ok: false as const, error: 'Choose a workout or training plan.', status: 400 };
      }
      const selection = planSelection?.data;
      const templateChoices = sourceKind === 'template' ? choicesSchema.optional().safeParse(record.choices) : null;
      if (templateChoices && !templateChoices.success) {
        return { ok: false as const, error: 'Choose a valid training plan and its workout options.', status: 400 };
      }
      const choices: WeeklyChoices = selection?.choices ?? templateChoices?.data ?? {};
      const requestKey = typeof record.requestKey === 'string' && record.requestKey.trim().length > 0 && record.requestKey.length <= 128
        ? record.requestKey.trim()
        : null;
      if (!Array.isArray(record.dates) || record.dates.some((date) => !isPlacementDate(date))) {
        return { ok: false as const, error: 'Choose valid calendar dates.', status: 400 };
      }
      const requestedDates = uniqueDates(record.dates);

      if (!requestKey) {
        return { ok: false as const, error: 'Something went wrong. Reload the page and try again.', status: 400 };
      }
      if (requestedDates.length === 0) {
        return { ok: false as const, error: 'Choose at least one day.', status: 400 };
      }
      const plannedTime = parsePlannedTime(record.timeLabel);
      if (!plannedTime.ok) {
        return { ok: false as const, error: plannedTime.error, status: 400 };
      }
      const timeLabel = plannedTime.timeLabel;
      if (selection && timeLabel !== null) {
        return { ok: false as const, error: 'Set a start time on each workout after adding the plan.', status: 400 };
      }
      const sortedChoices = Object.entries(choices).sort(([a], [b]) => a.localeCompare(b));
      let planIdentity: { version?: number; choices: typeof sortedChoices } | null = null;
      if (selection) planIdentity = { version: selection.version, choices: sortedChoices };
      else if (sortedChoices.length) planIdentity = { choices: sortedChoices };

      const payloadHash = createHash('sha256')
        .update(JSON.stringify({ sourceKind, sourceId, dates: requestedDates, timeLabel, ...planIdentity }))
        .digest('hex');
      const replay = await db.placementRequest.findUnique({
        where: { userId_requestKey: { userId: athleteId, requestKey } },
      });
      if (replay) return placementReplayResult(replay, payloadHash);

      try {
        const sessionIds = await db.$transaction(async (transaction) => {
          const tx = transaction as typeof prisma;
          const existing = await tx.placementRequest.findUnique({
            where: { userId_requestKey: { userId: athleteId, requestKey } },
          });
          if (existing) {
            const result = placementReplayResult(existing, payloadHash);
            if (!result.ok) throw new PlacementError(result.error, result.status);
            return result.sessionIds;
          }

          let placements: Array<{
            date: string;
            entry: Pick<Parameters<typeof createSourceCopyData>[0], 'sport' | 'title' | 'summary' | 'sportMetricsJson' | 'blocks'>;
            source: string;
            lineage: CatalogLineage;
          }>;
          let templateId: number | null = null;

          if (selection) {
            const plan = getBuiltInPlan(selection.sourceId);
            if (!plan) throw new PlacementError('Training plan not found.', 404);
            if (plan.version !== selection.version) {
              throw new PlacementError('This training plan has changed. Reload the page to see the latest version.', 409);
            }
            const rangeError = validateWeekRange(requestedDates);
            if (rangeError) throw new PlacementError(rangeError, 400);
            const weekCount = requestedDates.length / 7;
            const choiceError = validateWeeklyChoices(plan.slots, choices, weekCount);
            if (choiceError) throw new PlacementError(choiceError, 400);
            // The plan's week repeats for every week in the range, with that week's choices.
            const weekOffsets = Array.from({ length: weekCount }, (_, week) => week * 7);
            placements = weekOffsets.flatMap((offset) => selectPlanWorkouts(plan.slots, choicesForWeek(choices, offset / 7)).flatMap(({ weekday, option }) => option.workout
              ? [{
                  date: requestedDates[offset + weekday],
                  entry: catalogWorkoutToSourceEntry(option.workout),
                  source: BUILT_IN_PLAN_SOURCE,
                  lineage: { catalogWorkoutSlug: option.id, catalogPlanSlug: plan.slug, catalogPlanVersion: plan.version },
                }]
              : []));
          } else if (sourceKind === 'template' && typeof sourceId === 'number') {
            const template = await tx.template.findFirst({ where: { id: sourceId, ownerId: athleteId } });
            if (!template) throw new PlacementError('Training plan not found.', 404);
            const routine = parseTemplateRoutine(template.routineJson);
            if (!routine) throw new PlacementError('This training plan can’t be read. Edit it and save it again.', 400);
            const rangeError = validateRoutineDates(requestedDates);
            if (rangeError) throw new PlacementError(rangeError, 400);
            const slots = routineSlots(routine.entries).map(({ id, entries }) => ({ id, options: entries }));
            const choiceError = validateWeeklyChoices(slots, choices, Math.ceil(requestedDates.length / 7));
            if (choiceError) throw new PlacementError(choiceError, 400);
            templateId = template.id;
            placements = expandTemplateRoutine(routine, requestedDates, choices).map((placement) => ({
              ...placement,
              source: 'athlete-template',
              lineage: {
                catalogWorkoutSlug: placement.entry.catalogWorkoutSlug ?? placement.entry.sourceCatalogWorkoutSlug ?? null,
                catalogPlanSlug: template.catalogPlanSlug,
                catalogPlanVersion: template.catalogPlanVersion,
              },
            }));
          } else if (sourceKind === 'workout' && typeof sourceId === 'number') {
            const workout = await tx.session.findFirst({
              where: {
                id: sourceId,
                athleteId,
                planId: null,
                date: null,
              },
              include: { blocks: { orderBy: { sortOrder: 'asc' } } },
            });
            if (!workout) throw new PlacementError('Workout not found in your library.', 404);
            placements = requestedDates.map(date => ({ date, entry: workout, source: 'athlete-library-copy', lineage: catalogLineageOf(workout) }));
          } else {
            throw new PlacementError('Choose a workout or training plan.', 400);
          }

          if (placements.length > MAX_PLACEMENTS_PER_REQUEST) {
            throw new PlacementError(`That adds ${placements.length} workouts at once. Choose fewer weeks (at most ${MAX_PLACEMENTS_PER_REQUEST} workouts).`, 400);
          }

          await tx.placementRequest.create({
            data: { userId: athleteId, requestKey, payloadHash, sessionIdsJson: '[]' },
          });

          const createdSessionIds: number[] = [];
          const planForDate = createWeekPlanLookup(tx, athleteId);
          for (const { date, entry, source, lineage } of placements) {
            const plan = await planForDate(date);
            const created = await tx.session.create({
              data: createSourceCopyData({
                athleteId,
                planId: plan.id,
                date,
                templateId,
                source,
                lineage,
                sport: entry.sport,
                title: entry.title,
                summary: entry.summary,
                sportMetricsJson: entry.sportMetricsJson,
                timeLabel,
                blocks: entry.blocks,
              }),
            });
            createdSessionIds.push(created.id);
          }

          await tx.placementRequest.update({
            where: { userId_requestKey: { userId: athleteId, requestKey } },
            data: { sessionIdsJson: JSON.stringify(createdSessionIds) },
          });
          return createdSessionIds;
        }, { timeout: 20_000 });

        return { ok: true as const, sessionIds };
      } catch (error) {
        if (error instanceof PlacementError) {
          return { ok: false as const, error: error.message, status: error.status };
        }
        if (isPlacementRaceError(error)) {
          const winner = await db.placementRequest.findUnique({
            where: { userId_requestKey: { userId: athleteId, requestKey } },
          });
          if (winner) return placementReplayResult(winner, payloadHash);
        }
        throw error;
      }
    },
    async saveSession(athleteId: number, input: unknown, sessionId?: number, lineage?: Partial<CatalogLineage>, transaction?: SessionSaveTransaction) {
      const inputRecord = asRecord(input);
      const rawDates = Array.isArray(inputRecord.dates) ? inputRecord.dates : [];
      const dates = uniqueDates(
        rawDates.length > 0
          ? rawDates
          : typeof inputRecord.scheduledDate === 'string'
            ? [inputRecord.scheduledDate]
            : [],
      );

      if (dates.length === 0) {
        return { ok: false as const, error: 'Choose at least one day.', status: 400 };
      }
      if (sessionId !== undefined && dates.length !== 1) {
        return { ok: false as const, error: 'Edit one scheduled day at a time.', status: 400 };
      }

      const draft = normalizeSessionEditorDraft({
        ...inputRecord,
        scheduledDate: dates[0],
        athleteId,
        mode: sessionId ? 'planned' : 'create',
      });
      const validationError = validateSessionEditorDraft(draft);
      if (validationError) {
        return { ok: false as const, error: validationError, status: 400 };
      }

      if (draft.templateId !== null) {
        const template = await (transaction ?? db).template.findFirst({
          where: { id: draft.templateId, ownerId: athleteId },
          select: { id: true },
        });
        if (!template) {
          return { ok: false as const, error: 'Training plan not found.', status: 404 };
        }
      }

      const serialized = serializeSessionEditorDraft(draft);
      const blocks = createSessionEditorBlockData(serialized.blocks);

      if (sessionId !== undefined) {
        const existing = await db.session.findFirst({
          where: { id: sessionId, athleteId },
          select: { id: true, status: true, updatedAt: true, activity: { select: { id: true } } },
        });
        if (!existing) return { ok: false as const, error: 'Workout not found.', status: 404 };
        if (existing.activity || existing.status === 'completed') {
          return { ok: false as const, error: 'Workouts marked as done can’t be changed.', status: 409 };
        }

        const plan = await findOrCreatePlan(db, athleteId, dates[0]);
        const { blocks: blockWrite, ...sessionData } = createSessionData(athleteId, plan.id, serialized, blocks, dates[0]);
        // Claim the revision read above so a ride or completion that commits in between wins.
        const claimed = await db.$transaction(async (tx) => {
          const claim = await tx.session.updateMany({
            where: { id: sessionId, athleteId, status: existing.status, updatedAt: existing.updatedAt, activity: { is: null }, rideWorkoutLink: { is: null } },
            data: sessionData,
          });
          if (claim.count !== 1) return false;
          await tx.block.deleteMany({ where: { sessionId } });
          await tx.session.update({ where: { id: sessionId }, data: { blocks: blockWrite } });
          return true;
        });
        if (!claimed) {
          return { ok: false as const, error: 'This workout changed while you were editing it. Reload the page and try again.', status: 409 };
        }

        return { ok: true as const, sessionIds: [sessionId] };
      }

      const saveCopies = async (tx: SessionSaveTransaction) => {
        const sessionIds: number[] = [];
        const planForDate = createWeekPlanLookup(tx, athleteId);
        for (const date of dates) {
          const plan = await planForDate(date);
          const created = await tx.session.create({
            data: {
              ...createSessionData(athleteId, plan.id, serialized, blocks, date),
              source: serialized.templateId ? 'athlete-template' : 'athlete',
              ...lineage,
            },
            select: { id: true },
          });
          sessionIds.push(created.id);
        }
        return sessionIds;
      };

      const sessionIds = transaction ? await saveCopies(transaction) : await db.$transaction(saveCopies, { timeout: 20_000 });
      return { ok: true as const, sessionIds };
    },

    /**
     * Moves one of the athlete's own open sessions to another day without
     * touching its content. Completed sessions stay put.
     */
    async rescheduleSession(athleteId: number, sessionId: number, input: unknown) {
      const date = parseCalendarDay(asRecord(input).date);
      if (!date) return { ok: false as const, error: 'Choose a valid day.', status: 400 };

      try {
        return await db.$transaction(async (tx) => {
          const existing = await tx.session.findFirst({
            where: { id: sessionId, athleteId },
            select: {
              date: true,
              status: true,
              activity: { select: { id: true } },
            },
          });
          if (!existing?.date) throw new PlacementError('Workout not found.', 404);
          if (existing.activity || existing.status === 'completed') {
            throw new PlacementError('Workouts marked as done can’t be changed.', 409);
          }

          const plan = await findOrCreatePlan(tx, athleteId, date);
          const nextDate = parseISO(date);
          nextDate.setHours(existing.date.getHours(), existing.date.getMinutes(), existing.date.getSeconds(), existing.date.getMilliseconds());
          const moved = await tx.session.updateMany({
            where: {
              id: sessionId,
              athleteId,
              date: existing.date,
              status: existing.status,
              activity: { is: null }, rideWorkoutLink: { is: null },
            },
            data: {
              date: nextDate,
              planId: plan.id,
              ...(existing.status === 'missed' ? { status: 'planned' } : {}),
            },
          });
          if (moved.count !== 1) throw new PlacementError('This workout has changed. Reload your Calendar and try again.', 409);
          return { ok: true as const, sessionId, date };
        });
      } catch (error) {
        if (error instanceof PlacementError) return { ok: false as const, error: error.message, status: error.status };
        throw error;
      }
    },

    /** Removes an unfinished dated workout and issues a single-use Undo token. */
    async deleteSession(athleteId: number, sessionId: number) {
      try {
        return await db.$transaction(async (tx) => {
          await tx.sessionRemoval.deleteMany({ where: { expiresAt: { lte: new Date() } } });
          // Calendar editors claim the session row before writing its blocks. Lock it
          // before reading either so the snapshot includes any edit that won the lock.
          const [locked] = await tx.$queryRaw<{ id: number }[]>`
            SELECT "id" FROM "Session" WHERE "id" = ${sessionId} AND "athleteId" = ${athleteId}
            FOR UPDATE
          `;
          if (!locked) return { ok: false as const, error: 'Workout not found.', status: 404 };
          const { activity, athleteId: _owner, updatedAt: _updatedAt, blocks, ...session } =
            await tx.session.findUniqueOrThrow({
              where: { id: locked.id },
              include: {
                activity: { select: { id: true } },
                blocks: { orderBy: { sortOrder: 'asc' } },
              },
            });
          if (!session.date) return { ok: false as const, error: 'Only planned workouts can be removed.', status: 409 };
          if (activity || session.status === 'completed') {
            return { ok: false as const, error: 'Workouts marked as done can’t be changed.', status: 409 };
          }

          const snapshot: z.infer<typeof removedSessionSchema> = {
            ...session,
            date: session.date,
            blocks: blocks.map(({ sessionId: _session, ...block }) => block),
          };
          const undoToken = randomBytes(32).toString('base64url');
          const removal = {
            tokenHash: hashUndoToken(undoToken),
            snapshotJson: JSON.stringify(snapshot),
            expiresAt: new Date(Date.now() + UNDO_LIFETIME_MS),
          };
          await tx.session.delete({ where: { id: sessionId } });
          await tx.sessionRemoval.upsert({
            where: { athleteId_sessionId: { athleteId, sessionId } },
            create: { athleteId, sessionId, ...removal },
            update: removal,
          });
          return { ok: true as const, sessionId, undoToken };
        });
      } catch (error) {
        if (hasPrismaErrorCode(error, 'P2034') || hasPrismaErrorCode(error, 'P2028')) {
          return { ok: false as const, error: WORKOUT_CHANGED_ERROR, status: 409 };
        }
        throw error;
      }
    },

    async restoreSession(athleteId: number, undoToken: unknown) {
      if (typeof undoToken !== 'string' || !/^[\w-]{43}$/.test(undoToken)) return UNDO_UNAVAILABLE;

      try {
        return await db.$transaction(async (tx) => {
          const removal = await tx.sessionRemoval.delete({
            where: { tokenHash: hashUndoToken(undoToken), athleteId, expiresAt: { gt: new Date() } },
            select: { snapshotJson: true },
          });
          const { blocks, planId, templateId, ...session } = removedSessionSchema.parse(JSON.parse(removal.snapshotJson));
          const plan = planId === null ? null : await tx.plan.findFirst({ where: { id: planId, athleteId }, select: { id: true } });
          const template = templateId === null ? null : await tx.template.findFirst({ where: { id: templateId, ownerId: athleteId }, select: { id: true } });
          await tx.session.create({
            data: {
              ...session,
              athleteId,
              planId: plan?.id ?? (await findOrCreatePlan(tx, athleteId, format(session.date, 'yyyy-MM-dd'))).id,
              templateId: template?.id ?? null,
              blocks: { create: blocks },
            },
          });
          return { ok: true as const, sessionId: session.id, date: format(session.date, 'yyyy-MM-dd') };
        });
      } catch (error) {
        if (hasPrismaErrorCode(error, 'P2025')) return UNDO_UNAVAILABLE;
        if (hasPrismaErrorCode(error, 'P2002')) {
          return { ok: false as const, error: 'This workout is already back on your Calendar.', status: 409 as const };
        }
        if (hasPrismaErrorCode(error, 'P2034')) return { ok: false as const, error: WORKOUT_CHANGED_ERROR, status: 409 };
        throw error;
      }
    },
  };
}

const removedBlockSchema = z.object({
  id: z.number().int().positive(),
  kind: z.string(),
  zone: z.number().int(),
  durationSec: z.number().int(),
  reps: z.number().int().nullable(),
  targetType: z.string().nullable(),
  targetLow: z.number().int().nullable(),
  targetHigh: z.number().int().nullable(),
  targetMode: z.string(),
  targetReference: z.string().nullable(),
  targetLowDecimal: z.string().nullable(),
  targetHighDecimal: z.string().nullable(),
  note: z.string().nullable(),
  skipped: z.boolean(),
  sortOrder: z.number().int(),
});

const removedSessionSchema = z.object({
  id: z.number().int().positive(),
  planId: z.number().int().nullable(),
  templateId: z.number().int().nullable(),
  date: z.coerce.date(),
  timeLabel: z.string().nullable(),
  sport: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  athleteNotes: z.string().nullable(),
  plannedBaselineJson: z.string().nullable(),
  rpe: z.number().int().nullable(),
  sportMetricsJson: z.string().nullable(),
  status: z.string(),
  source: z.string(),
  catalogWorkoutSlug: z.string().nullable(),
  catalogPlanSlug: z.string().nullable(),
  catalogPlanVersion: z.number().int().nullable(),
  adjusted: z.boolean(),
  createdAt: z.coerce.date(),
  blocks: z.array(removedBlockSchema),
});

function hashUndoToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function hasPrismaErrorCode(error: unknown, code: string) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

class PlacementError extends Error {
  readonly status: 400 | 404 | 409;

  constructor(message: string, status: 400 | 404 | 409) {
    super(message);
    this.status = status;
  }
}

function placementReplayResult(
  request: { payloadHash: string; sessionIdsJson: string },
  payloadHash: string,
) {
  if (request.payloadHash !== payloadHash) {
    return { ok: false as const, error: 'Something went wrong. Reload the page and try again.', status: 409 as const };
  }
  try {
    const sessionIds = JSON.parse(request.sessionIdsJson);
    if (Array.isArray(sessionIds) && sessionIds.every((id) => Number.isInteger(id) && id > 0)) {
      return { ok: true as const, sessionIds: sessionIds as number[] };
    }
  } catch {
    // A malformed row cannot safely be replayed.
  }
  return { ok: false as const, error: 'Could not confirm that this was added. Check your Calendar before you try again.', status: 409 as const };
}

function isPlacementRaceError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError
    && (error.code === 'P2002' || error.code === 'P1008' || error.code === 'P2028');
}

export type WeekPlanDatabase = { plan: { upsert(args: Prisma.PlanUpsertArgs): Promise<{ id: number }> } };

function createWeekPlanLookup(db: WeekPlanDatabase, athleteId: number) {
  const weekPlans = new Map<number, ReturnType<typeof findOrCreatePlan>>();
  return (date: string) => {
    const weekKey = startOfWeek(parseISO(date), { weekStartsOn: 1 }).getTime();
    const cached = weekPlans.get(weekKey);
    if (cached) return cached;

    const plan = findOrCreatePlan(db, athleteId, date);
    weekPlans.set(weekKey, plan);
    return plan;
  };
}

export async function findOrCreatePlan(db: WeekPlanDatabase, athleteId: number, dateInput: string) {
  const date = parseISO(dateInput);
  const startDate = startOfWeek(date, { weekStartsOn: 1 });
  return upsertWeekPlan(db, athleteId, startDate, endOfWeek(date, { weekStartsOn: 1 }), `Week of ${format(startDate, 'd MMM yyyy')}`);
}

/**
 * The athlete's one plan row for a week. The unique (athlete, start, end) index makes this a
 * single INSERT ... ON CONFLICT, so concurrent saves share a row instead of racing to create
 * two, and a conflict never aborts the caller's transaction.
 */
export function upsertWeekPlan(db: WeekPlanDatabase, athleteId: number, startDate: Date, endDate: Date, name: string) {
  return db.plan.upsert({
    where: { athleteId_startDate_endDate: { athleteId, startDate, endDate } },
    create: { athleteId, name, startDate, endDate },
    // A no-op write: an empty update makes Prisma fall back to a racy read-then-insert.
    update: { athleteId },
  });
}

function createSessionData(
  athleteId: number,
  planId: number,
  serialized: ReturnType<typeof serializeSessionEditorDraft>,
  blocks: Array<{
    kind: string;
    zone: number;
    durationSec: number;
    reps: number | null;
    targetType: string | null;
    targetMode: string;
    targetReference: string | null;
    targetLow: number | null;
    targetHigh: number | null;
    targetLowDecimal: string | null;
    targetHighDecimal: string | null;
    note: string | null;
    skipped: boolean;
    sortOrder: number;
  }>,
  date: string,
) {
  return {
    athleteId,
    planId,
    templateId: serialized.templateId,
    date: parseISO(`${date}T00:00:00.000Z`),
    timeLabel: serialized.timeLabel,
    sport: serialized.sport,
    title: serialized.title,
    summary: serialized.summary,
    athleteNotes: serialized.athleteNotes,
    rpe: serialized.rpe,
    sportMetricsJson: JSON.stringify(serialized.sportMetrics),
    status: 'planned',
    adjusted: false,
    blocks: { create: blocks },
  };
}

function createSourceCopyData(input: {
  athleteId: number;
  planId: number;
  date: string;
  templateId: number | null;
  source: string;
  lineage: CatalogLineage;
  sport: string;
  title: string;
  summary: string | null;
  sportMetricsJson: string | null;
  timeLabel: string | null;
  blocks: Array<{
    kind: string;
    zone: number;
    durationSec: number;
    reps: number | null;
    targetType: string | null;
    targetMode?: string | null;
    targetReference?: string | null;
    targetLow: number | null;
    targetHigh: number | null;
    targetLowDecimal?: string | null;
    targetHighDecimal?: string | null;
    note: string | null;
    skipped?: boolean;
    sortOrder: number;
  }>,
}) {
  return {
    athleteId: input.athleteId,
    planId: input.planId,
    templateId: input.templateId,
    date: parseISO(`${input.date}T00:00:00.000Z`),
    timeLabel: input.timeLabel,
    sport: input.sport,
    title: input.title,
    summary: input.summary,
    athleteNotes: null,
    rpe: null,
    sportMetricsJson: input.sportMetricsJson,
    status: 'planned',
    source: input.source,
    ...input.lineage,
    adjusted: false,
    blocks: { create: sourceBlockCreateData(input.blocks) },
  };
}

/** Block rows for an independent copy of stored or snapshotted workout blocks. */
export function sourceBlockCreateData(blocks: Parameters<typeof createSourceCopyData>[0]['blocks']) {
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
    note: block.note,
    skipped: block.skipped ?? false,
    sortOrder: block.sortOrder,
  }));
}

function uniqueDates(values: unknown[]) {
  return Array.from(
    new Set(
      values
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value))
        .filter((value) => isValid(parseISO(`${value}T00:00:00.000Z`))),
    ),
  ).sort();
}

function asRecord(input: unknown): Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    ? input as Record<string, unknown>
    : {};
}

export const athletePlannerService = createAthletePlannerService();
