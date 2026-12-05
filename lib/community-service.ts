import { prisma } from './prisma.ts';
import { sourceBlockCreateData } from './athlete-planner-service.ts';
import { derivePlannerSourceDurationSec } from './planner-source-metrics.ts';
import { parseTemplateRoutine, routineSlots, type TemplateRoutine } from './template-routine.ts';

/** How many shared items one Community list loads, newest first. */
const COMMUNITY_LIST_LIMIT = 300;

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

/**
 * Serializes an owner's plan edits and visibility changes, so a shared plan
 * never ends up using a workout made private at the same moment.
 */
export async function lockOwnerSharing(tx: Pick<Transaction, '$executeRaw'>, ownerId: number) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${7_310_001}::int, ${ownerId}::int)`;
}

/** Saved workout ids the owner would newly share, private ones only. */
export async function privateOwnWorkoutIds(tx: Pick<Transaction, 'session'>, ownerId: number, ids: number[]) {
  if (!ids.length) return [];
  const rows = await tx.session.findMany({ where: { id: { in: ids }, athleteId: ownerId, date: null, planId: null, publishedAt: null }, select: { id: true } });
  return rows.map(row => row.id);
}

/** Saved workouts only: undated, outside any calendar week. */
const standalone = { date: null, planId: null } as const;

const publicWorkoutSelect = {
  id: true, athleteId: true, sport: true, title: true, summary: true, sportMetricsJson: true,
  catalogWorkoutSlug: true, publishedAt: true, updatedAt: true,
  blocks: { orderBy: { sortOrder: 'asc' as const } },
  athlete: { select: { name: true } },
};

type PublicWorkoutRow = {
  athleteId: number | null;
  athlete: { name: string | null } | null;
};

function toPublicWorkout<T extends PublicWorkoutRow>({ athlete, athleteId, ...workout }: T, viewerId: number) {
  return { ...workout, author: publicAuthorName(athlete?.name), mine: athleteId === viewerId, templateId: null };
}

/** One row per planned workout; options read "A or B" and count the first option's time. */
function planEntries(routine: TemplateRoutine) {
  return routineSlots(routine.entries).map(({ weekday, entries: [{ entry: first }, ...others] }) => ({
    weekday,
    title: [first, ...others.map(({ entry }) => entry)].map(entry => entry.title).join(' or '),
    sport: first.sport,
    durationSec: derivePlannerSourceDurationSec(first.blocks),
  }));
}

/** Workout ids a plan's entries were built from; snapshots of deleted workouts keep their old id. */
function routineWorkoutIds(routine: TemplateRoutine) {
  return [...new Set(routine.entries.flatMap(entry => entry.workoutId === undefined ? [] : [entry.workoutId]))];
}

export function createCommunityService({ db = prisma, now = () => new Date() }: { db?: typeof prisma; now?: () => Date } = {}) {
  /**
   * Runs one copy per (viewer, requestKey). The request row is written in the copy's transaction,
   * so a concurrent duplicate fails on the unique key, rolls back its copy and returns the first.
   */
  async function copyOnce(
    viewerId: number, requestKey: unknown, sourceKind: 'workout' | 'plan', sourceId: number,
    copy: (tx: Transaction) => Promise<{ resultId: number; copiedWorkouts: number } | Failure>,
  ): Promise<{ ok: true; resultId: number; copiedWorkouts: number } | Failure> {
    if (typeof requestKey !== 'string' || !COPY_REQUEST_KEY.test(requestKey)) return fail('Something went wrong. Reload the page and try again.', 400);
    const identity = { userId_requestKey: { userId: viewerId, requestKey } };
    const replay = async () => {
      const prior = await db.communityCopyRequest.findUnique({ where: identity });
      if (!prior) return null;
      if (prior.sourceKind !== sourceKind || prior.sourceId !== sourceId) return fail('Something went wrong. Reload the page and try again.', 409);
      // The first copy was saved and has since been deleted: say so once, then let the next try make a new copy.
      const exists = sourceKind === 'plan'
        ? await db.template.count({ where: { id: prior.resultId, ownerId: viewerId } })
        : await db.session.count({ where: { id: prior.resultId, athleteId: viewerId } });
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
        await tx.communityCopyRequest.create({ data: { userId: viewerId, requestKey, sourceKind, sourceId, ...result } });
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
    /** Workouts other athletes share, newest first. */
    async listWorkouts(viewerId: number) {
      const rows = await db.session.findMany({
        where: { ...standalone, publishedAt: { not: null }, athleteId: { not: viewerId } },
        select: publicWorkoutSelect,
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: COMMUNITY_LIST_LIMIT,
      });
      return rows.map(row => toPublicWorkout(row, viewerId));
    },

    /** One shared workout, including the viewer's own. */
    async getWorkout(viewerId: number, workoutId: number) {
      const row = await db.session.findFirst({
        where: { id: workoutId, ...standalone, publishedAt: { not: null }, athleteId: { not: null } },
        select: publicWorkoutSelect,
      });
      return row ? toPublicWorkout(row, viewerId) : null;
    },

    /** Training plans other athletes share, as a weekly summary without workout content. */
    async listPlans(viewerId: number) {
      const rows = await db.template.findMany({
        where: { publishedAt: { not: null }, ownerId: { not: viewerId } },
        select: { id: true, name: true, summary: true, routineJson: true, publishedAt: true, owner: { select: { name: true } } },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        take: COMMUNITY_LIST_LIMIT,
      });
      return rows.flatMap(({ routineJson, owner, ...plan }) => {
        const routine = parseTemplateRoutine(routineJson);
        return routine ? [{ ...plan, author: publicAuthorName(owner.name), entries: planEntries(routine) }] : [];
      });
    },

    async setWorkoutPublic(ownerId: number, workoutId: number, makePublic: boolean) {
      return db.$transaction(async tx => {
        await lockOwnerSharing(tx, ownerId);
        const workout = await tx.session.findFirst({ where: { id: workoutId, athleteId: ownerId, ...standalone }, select: { id: true, publishedAt: true } });
        if (!workout) return fail('Workout not found.', 404);
        if (makePublic) {
          if (!workout.publishedAt) await tx.session.update({ where: { id: workout.id }, data: { publishedAt: now() } });
          return { ok: true as const };
        }
        // A shared plan shares its workouts, so they stay public while such a plan uses them.
        const sharedPlans = await tx.template.findMany({ where: { ownerId, publishedAt: { not: null } }, select: { name: true, routineJson: true }, orderBy: { name: 'asc' } });
        const usedBy = sharedPlans.filter(plan => {
          const routine = parseTemplateRoutine(plan.routineJson);
          return routine !== null && routineWorkoutIds(routine).includes(workout.id);
        });
        if (usedBy.length) {
          const names = usedBy.map(plan => `“${plan.name}”`).join(', ');
          return fail(`Your shared training ${usedBy.length === 1 ? 'plan' : 'plans'} ${names} ${usedBy.length === 1 ? 'uses' : 'use'} this workout. Make ${usedBy.length === 1 ? 'that plan' : 'those plans'} private first.`, 409);
        }
        if (workout.publishedAt) await tx.session.update({ where: { id: workout.id }, data: { publishedAt: null } });
        return { ok: true as const };
      });
    },

    /**
     * Sharing a plan also shares every saved workout it was built from. `approvedWorkoutIds`
     * are the private workouts the owner saw in the confirmation; if the plan now shares
     * others, nothing changes and the owner reviews again. Making it private leaves those workouts shared.
     */
    async setPlanPublic(ownerId: number, templateId: number, makePublic: boolean, approvedWorkoutIds: readonly number[] = []) {
      return db.$transaction(async tx => {
        await lockOwnerSharing(tx, ownerId);
        const template = await tx.template.findFirst({ where: { id: templateId, ownerId }, select: { id: true, routineJson: true, publishedAt: true } });
        if (!template) return fail('Training plan not found.', 404);
        if (!makePublic) {
          if (template.publishedAt) await tx.template.update({ where: { id: template.id }, data: { publishedAt: null } });
          return { ok: true as const, sharedWorkouts: 0 };
        }
        const routine = parseTemplateRoutine(template.routineJson);
        if (!routine) return fail('This training plan can’t be read. Edit it and save again before sharing it.', 400);
        const toShare = await privateOwnWorkoutIds(tx, ownerId, routineWorkoutIds(routine));
        if (toShare.some(id => !approvedWorkoutIds.includes(id))) return fail('This training plan changed since you opened it. Reload the page and review which workouts it shares.', 409);
        const publishedAt = now();
        if (!template.publishedAt) await tx.template.update({ where: { id: template.id }, data: { publishedAt } });
        const shared = await tx.session.updateMany({ where: { id: { in: toShare } }, data: { publishedAt } });
        return { ok: true as const, sharedWorkouts: shared.count };
      });
    },

    /** An independent copy in the viewer's My workouts. A retry with the same `requestKey` returns the first copy. */
    async copyWorkout(viewerId: number, workoutId: number, requestKey: unknown) {
      const result = await copyOnce(viewerId, requestKey, 'workout', workoutId, async tx => {
        const source = await tx.session.findFirst({
          where: { id: workoutId, ...standalone, publishedAt: { not: null }, athleteId: { not: null } },
          include: { blocks: { orderBy: { sortOrder: 'asc' } } },
        });
        if (!source) return fail('This workout is no longer shared.', 404);
        const created = await tx.session.create({
          data: {
            athleteId: viewerId, ...standalone, sport: source.sport, title: source.title, summary: source.summary,
            sportMetricsJson: source.sportMetricsJson, status: 'planned', source: 'athlete-library',
            catalogWorkoutSlug: source.catalogWorkoutSlug,
            blocks: { create: sourceBlockCreateData(source.blocks) },
          },
          select: { id: true },
        });
        return { resultId: created.id, copiedWorkouts: 1 };
      });
      return result.ok ? { ok: true as const, workoutId: result.resultId } : result;
    },

    /**
     * Copies a shared plan into My training plans and its own workouts into My workouts, so the copy
     * stays editable. A retry with the same `requestKey` returns the first copy.
     */
    async copyPlan(viewerId: number, templateId: number, requestKey: unknown) {
      const result = await copyOnce(viewerId, requestKey, 'plan', templateId, async tx => {
        const source = await tx.template.findFirst({ where: { id: templateId, publishedAt: { not: null } } });
        const routine = source ? parseTemplateRoutine(source.routineJson) : null;
        if (!source || !routine) return fail('This training plan is no longer shared.', 404);
        const copies = new Map<number, number>();
        for (const entry of routine.entries) {
          if (entry.workoutId === undefined || copies.has(entry.workoutId)) continue;
          const created = await tx.session.create({
            data: {
              athleteId: viewerId, ...standalone, sport: entry.sport, title: entry.title, summary: entry.summary,
              sportMetricsJson: entry.sportMetricsJson, status: 'planned', source: 'athlete-library',
              catalogWorkoutSlug: entry.sourceCatalogWorkoutSlug ?? null,
              blocks: { create: sourceBlockCreateData(entry.blocks) },
            },
            select: { id: true },
          });
          copies.set(entry.workoutId, created.id);
        }
        const entries = routine.entries.map(entry => entry.workoutId === undefined ? entry : { ...entry, workoutId: copies.get(entry.workoutId)! });
        const created = await tx.template.create({
          data: {
            ownerId: viewerId, name: source.name, summary: source.summary,
            routineJson: JSON.stringify({ ...routine, entries }),
            catalogPlanSlug: source.catalogPlanSlug, catalogPlanVersion: source.catalogPlanVersion,
          },
          select: { id: true },
        });
        return { resultId: created.id, copiedWorkouts: copies.size };
      });
      return result.ok ? { ok: true as const, templateId: result.resultId, copiedWorkouts: result.copiedWorkouts } : result;
    },
  };
}

export const communityService = createCommunityService();
