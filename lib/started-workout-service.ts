import { createHash } from 'node:crypto';
import { Prisma } from './generated/prisma/client.ts';

import { catalogLineageOf, type CatalogLineage } from './catalog-lineage.ts';
import { createCommunityService } from './community-service.ts';
import { prisma } from './prisma.ts';
import { createSessionEditorBlockData, createSessionEditorDraftFromPersisted, normalizeSessionEditorDraft, serializeSessionEditorDraft, validateSessionEditorDraft } from './session-editor.ts';
import { ownedWorkoutWhere } from './workout-library-service.ts';
import { STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { workoutCatalog } from './workout-catalog/index.ts';
import { findCatalogWorkout } from './workout-catalog/query.ts';
import { catalogWorkoutToSessionInput } from './workout-catalog/session.ts';
import type { CatalogWorkout } from './workout-catalog/types.ts';

export type StartSource = { kind: 'catalog'; slug: string } | { kind: 'workout' | 'community'; id: number };
export type StartResult =
  | { ok: true; sessionId: number }
  | { ok: false; error: string; status: 400 | 404 };

const ABANDONED_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

type Deps = { db?: typeof prisma; catalog?: readonly CatalogWorkout[]; now?: () => Date };

export function createStartedWorkoutService({ db = prisma, catalog = workoutCatalog, now = () => new Date() }: Deps = {}) {
  /** The workout's content and the public-library lineage its started copy keeps. */
  async function loadContent(athleteId: number, source: StartSource) {
    if (source.kind === 'catalog') {
      const workout = findCatalogWorkout(catalog, source.slug);
      if (!workout) return null;
      const lineage: CatalogLineage = { catalogWorkoutSlug: workout.slug };
      return { draft: normalizeSessionEditorDraft({ ...catalogWorkoutToSessionInput(workout), mode: 'create', athleteId }), lineage, structureJson: null };
    }
    if (source.kind === 'community') {
      const workout = await createCommunityService({ db }).getWorkout(athleteId, source.id);
      return workout
        ? { draft: createSessionEditorDraftFromPersisted('create', { ...workout, date: null, scheduledDate: null }), lineage: catalogLineageOf(workout) }
        : null;
    }
    const workout = await db.session.findFirst({
      where: { id: source.id, ...ownedWorkoutWhere(athleteId) },
      include: {
        blocks: { orderBy: { sortOrder: 'asc' } },
      },
    });
    return workout
      ? { draft: createSessionEditorDraftFromPersisted('create', { ...workout, date: null, scheduledDate: null }), lineage: catalogLineageOf(workout), structureJson: workout.structureJson }
      : null;
  }

  return {
    /** Reopens a matching unsaved copy so the rider can recover its recording. */
    async start(athleteId: number, source: StartSource): Promise<StartResult> {
      const loaded = await loadContent(athleteId, source);
      if (!loaded) return { ok: false, error: 'Workout not found.', status: 404 };
      const { draft, lineage, structureJson } = loaded;
      const invalid = validateSessionEditorDraft(draft);
      if (invalid) return { ok: false, error: invalid, status: 400 };

      const serialized = serializeSessionEditorDraft(draft);
      const blocks = createSessionEditorBlockData(serialized.blocks);
      const content = {
        title: serialized.title,
        summary: serialized.summary,
      };
      const hashWithTitle = (title: string, sportMetricsJson = '{"ftp":null,"thresholdHr":null}') => createHash('sha256').update(JSON.stringify({
        // Preserve existing PlacementRequest receipts when a start is retried.
        sport: 'BIKING', title, summary: content.summary, sportMetricsJson, blocks,
      })).digest('hex');
      const payloadHash = hashWithTitle(content.title);
      const requestKey = `start:${source.kind}:${source.kind === 'catalog' ? source.slug : source.id}`;
      const identity = { userId_requestKey: { userId: athleteId, requestKey } };

      return db.$transaction(async (tx) => {
        // Serializes starts of one workout, so concurrent taps share a session.
        await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`start-workout:${athleteId}:${requestKey}`}, 0))`);

        const previous = await tx.placementRequest.findUnique({ where: identity });
        const matches = (title: string, hash = hashWithTitle(title)) => previous?.payloadHash === hash
          || (previous?.legacySportMetricsJson != null && previous.payloadHash === hashWithTitle(title, previous.legacySportMetricsJson));
        const matchesCurrent = matches(content.title, payloadHash);
        const previousId = previous && (source.kind === 'catalog' || matchesCurrent)
          ? Number(JSON.parse(previous.sessionIdsJson)[0])
          : null;
        const unsaved = previousId
          ? await tx.session.findFirst({
              where: { id: previousId, athleteId, source: STARTED_WORKOUT_SOURCE, date: null, status: 'planned', activity: { is: null }, rideWorkoutLink: { is: null } },
              select: { id: true, title: true },
            })
          : null;
        // A catalog rename can resume the same session if the rest of its content still matches.
        if (unsaved && (matchesCurrent || (source.kind === 'catalog' && matches(unsaved.title)))) {
          return { ok: true as const, sessionId: unsaved.id };
        }

        await tx.session.deleteMany({
          where: { athleteId, source: STARTED_WORKOUT_SOURCE, date: null, activity: { is: null }, rideWorkoutLink: { is: null }, updatedAt: { lt: new Date(now().getTime() - ABANDONED_AFTER_MS) } },
        });
        const created = await tx.session.create({
          data: { athleteId, date: null, ...content, ...lineage, structureJson, status: 'planned', source: STARTED_WORKOUT_SOURCE, blocks: { create: blocks } },
          select: { id: true },
        });
        const pointer = { payloadHash, sessionIdsJson: JSON.stringify([created.id]) };
        await tx.placementRequest.upsert({ where: identity, create: { userId: athleteId, requestKey, ...pointer }, update: pointer });
        return { ok: true as const, sessionId: created.id };
      });
    },
  };
}

export const startedWorkoutService = createStartedWorkoutService();
