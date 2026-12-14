import { prisma } from './prisma.ts';
import { STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { sourceBlockCreateData } from './workout-library-service.ts';
import { parsePositiveInteger } from './route-params.ts';
import { parsePerformanceProfileJson } from './performance-profile.ts';
import { toCommunityWorkoutCard } from './workout-card.ts';

const PAGE_SIZE = 100;

export function parseCommunityCursor(value: string) {
  const match = /^(\d{1,15})\.(\d+)$/.exec(value);
  if (!match) return null;
  const id = parsePositiveInteger(match[2]);
  return id ? { publishedAt: new Date(Number(match[1])), id } : null;
}

type Failure = { ok: false; error: string; status: number };
/** Client-generated key for one "Save a copy" intent; retries reuse it. */
const COPY_REQUEST_KEY = /^[a-zA-Z0-9-]{16,80}$/;
const fail = (error: string, status: number): Failure => ({ ok: false, error, status });

/** Authors appear by first name and last initial ("Erik L."), never by email. */
export function publicAuthorName(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length || parts.some(part => part.includes('@'))) return 'A TempoBuilder athlete';
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

type Transaction = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Saved workouts only: undated and reusable. */
const standalone = { date: null, source: { not: STARTED_WORKOUT_SOURCE } } as const;

function visibleTo(viewerId: number) {
  return { ...standalone, publishedAt: { not: null }, athleteId: { not: viewerId } };
}

const publicWorkoutSelect = {
  id: true, athleteId: true, title: true, summary: true,
  catalogWorkoutSlug: true, publishedAt: true, updatedAt: true,
  blocks: { orderBy: { sortOrder: 'asc' as const } },
  athlete: { select: { name: true } },
};

type PublicWorkoutRow = {
  athleteId: number | null;
  athlete: { name: string | null } | null;
};

function toPublicWorkout<T extends PublicWorkoutRow>({ athlete, athleteId, ...workout }: T, viewerId: number) {
  return { ...workout, author: publicAuthorName(athlete?.name), mine: athleteId === viewerId };
}

export function createCommunityService({ db = prisma, now = () => new Date() }: { db?: typeof prisma; now?: () => Date } = {}) {
  /**
   * Runs one copy per (viewer, requestKey). The request row is written in the copy's transaction,
   * so a concurrent duplicate fails on the unique key, rolls back its copy and returns the first.
   */
  async function copyOnce(
    viewerId: number, requestKey: unknown, sourceId: number,
    copy: (tx: Transaction) => Promise<{ resultId: number; copiedWorkouts: number } | Failure>,
  ): Promise<{ ok: true; resultId: number; copiedWorkouts: number } | Failure> {
    if (typeof requestKey !== 'string' || !COPY_REQUEST_KEY.test(requestKey)) return fail('Something went wrong. Reload the page and try again.', 400);
    const identity = { userId_requestKey: { userId: viewerId, requestKey } };
    const replay = async () => {
      const prior = await db.communityCopyRequest.findUnique({ where: identity });
      if (!prior) return null;
      if (prior.sourceKind !== 'workout' || prior.sourceId !== sourceId) return fail('Something went wrong. Reload the page and try again.', 409);
      // The first copy was saved and has since been deleted: say so once, then let the next try make a new copy.
      const exists = await db.session.count({ where: { id: prior.resultId, athleteId: viewerId } });
      if (!exists) {
        await db.communityCopyRequest.deleteMany({ where: { id: prior.id } });
        return fail('You saved this copy earlier and then deleted it. Try again to save a new copy.', 410);
      }
      return { ok: true as const, resultId: prior.resultId, copiedWorkouts: prior.copiedWorkouts };
    };
    const prior = await replay();
    if (prior) return prior;
    try {
      return await db.$transaction(async tx => {
        const result = await copy(tx);
        if ('ok' in result) return result;
        await tx.communityCopyRequest.create({ data: { userId: viewerId, requestKey, sourceKind: 'workout', sourceId, ...result } });
        return { ok: true as const, ...result };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        const winner = await replay();
        if (winner) return winner;
      }
      throw error;
    }
  }

  return {
    countWorkouts(viewerId: number) {
      return db.session.count({ where: visibleTo(viewerId) });
    },

    /** Seek by both fields so equal timestamps and unpublished boundary rows cannot hide older cards. */
    async listWorkouts(viewerId: number, before: ReturnType<typeof parseCommunityCursor> = null) {
      const [viewer, rows] = await Promise.all([
        db.user.findUniqueOrThrow({ where: { id: viewerId }, select: { performanceProfileJson: true } }),
        db.session.findMany({
          where: {
            ...visibleTo(viewerId),
            ...(before ? { OR: [
              { publishedAt: { lt: before.publishedAt } },
              { publishedAt: before.publishedAt, id: { lt: before.id } },
            ] } : {}),
          },
          select: publicWorkoutSelect,
          orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
          take: PAGE_SIZE + 1,
        }),
      ]);
      const profile = parsePerformanceProfileJson(viewer.performanceProfileJson);
      const last = rows.length > PAGE_SIZE ? rows[PAGE_SIZE - 1] : null;
      return {
        workouts: rows.slice(0, PAGE_SIZE).map(row => toCommunityWorkoutCard(toPublicWorkout(row, viewerId), profile)),
        next: last?.publishedAt ? `${last.publishedAt.getTime()}.${last.id}` : null,
      };
    },

    /** One shared workout, including the viewer's own. */
    async getWorkout(viewerId: number, workoutId: number) {
      const row = await db.session.findFirst({
        where: { id: workoutId, ...standalone, publishedAt: { not: null }, athleteId: { not: null } },
        select: { ...publicWorkoutSelect, structureJson: true },
      });
      return row ? toPublicWorkout(row, viewerId) : null;
    },

    async setWorkoutPublic(ownerId: number, workoutId: number, makePublic: boolean) {
      const where = { id: workoutId, athleteId: ownerId, ...standalone };
      while (true) {
        const workout = await db.session.findFirst({ where, select: { publishedAt: true, updatedAt: true } });
        if (!workout) return fail('Workout not found.', 404);
        if (makePublic === Boolean(workout.publishedAt)) return { ok: true as const };

        // Retry if another write changed the content revision or visibility after the read.
        const { count } = await db.session.updateMany({
          where: { ...where, publishedAt: workout.publishedAt, updatedAt: workout.updatedAt },
          data: { publishedAt: makePublic ? now() : null, updatedAt: workout.updatedAt },
        });
        if (count) return { ok: true as const };
      }
    },

    /** An independent copy in the viewer's My workouts. A retry with the same `requestKey` returns the first copy. */
    async copyWorkout(viewerId: number, workoutId: number, requestKey: unknown) {
      const result = await copyOnce(viewerId, requestKey, workoutId, async tx => {
        const source = await tx.session.findFirst({
          where: { id: workoutId, ...standalone, publishedAt: { not: null }, athleteId: { not: null } },
          include: { blocks: { orderBy: { sortOrder: 'asc' } } },
        });
        if (!source) return fail('This workout is no longer shared.', 404);
        const created = await tx.session.create({
          data: {
            athleteId: viewerId, title: source.title, summary: source.summary,
            status: 'planned', source: 'athlete-library',
            catalogWorkoutSlug: source.catalogWorkoutSlug,
            structureJson: source.structureJson,
            blocks: { create: sourceBlockCreateData(source.blocks) },
          },
          select: { id: true },
        });
        return { resultId: created.id, copiedWorkouts: 1 };
      });
      return result.ok ? { ok: true as const, workoutId: result.resultId } : result;
    },
  };
}

export const communityService = createCommunityService();
