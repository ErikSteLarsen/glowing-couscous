import { Prisma, type Block } from '@prisma/client';
import { isRideSport, RIDE_SPORT } from './sport.ts';
import { hasExecutionSteps } from './athlete-execution.ts';
import { prisma } from './prisma.ts';
import { derivePersistedWorkoutMetrics } from './workout-block-metrics.ts';
import { getTempoZoneMeta } from './tempo-blocks.ts';
import { parseActivitySegments, parseActivityTelemetry } from './activity-metrics.ts';
import { parsePerformanceProfileJson, type PerformanceProfile } from './performance-profile.ts';
import { formatResolvedWorkoutTarget, formatWorkoutTarget } from './workout-target-resolution.ts';
import { normalizeWorkoutTarget, type WorkoutTarget, type WorkoutTargetReference } from './workout-targets.ts';
import { isWorkoutRide, workoutRideActivitySelect, workoutRideSessionWhere } from './home-summary.ts';
import { createCommunityService } from './community-service.ts';
import { ownedWorkoutWhere } from './workout-library-service.ts';
import { toCommunityWorkoutCard, toOwnedWorkoutCard } from './workout-card.ts';
import type { OwnedWorkoutRecord } from './owned-workout-summary.ts';
import { workoutContentKey } from './workout-recovery.ts';
import { stravaActivityUrl } from './strava-post.ts';
import { recordedTss } from './session-load.ts';
import { createSessionEditorDraftFromPersisted } from './session-editor.ts';
import { isUnsavedStartedWorkout, STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { fromDayKey, toDayKey } from './day-key.ts';
import { dayKeyInZone, todayInZone } from './user-time.ts';
import { APP_RECORDED_ACTIVITY_WHERE, appRecordedActivitySql, isActivityOnlySession, isAppRecordedActivity } from './activity-source.ts';
import { ACTIVITY_PAGE_SIZE, parseActivityFilters, type ActivityFilters } from './activity-navigation.ts';
import { getSessionDisplayStatus, SKIPPED_SESSION_STATUS } from './athlete-session-status-service.ts';
import { freeRideSeconds, readRideExecution, rideWorkoutResults, summarizeRideStructure, type RideExecution } from './ride/ride-execution.ts';

import { buildActivityTrace, isFreeRideRecording, dominantRecordedZone, parseActivityTrace, rideReviewBands, type RideOverview } from './activity-review.ts';

const detailActivity = {
  id: true, sessionId: true, importTitle: true, importedSessionStatus: true, recordedWith: true, externalSource: true,
  tss: true, durationSec: true, distanceMeters: true, rpe: true, notes: true, metricsSource: true,
  zoneDistributionJson: true, rideExecutionJson: true, traceJson: true,
  workoutLinks: { select: { sessionId: true } },
  _count: { select: { workoutLinks: true } }, startedAt: true,
} satisfies Prisma.ActivitySelect;

type AthleteServiceDeps = {
  db?: typeof prisma;
  now?: () => Date;
};

function rideSessionState(session: { status: string; activity: { id: number } | null; rideWorkoutLink?: unknown }): 'planned' | 'skipped' | 'completed' {
  if (session.activity || session.rideWorkoutLink || session.status === 'completed') return 'completed';
  if (session.status === SKIPPED_SESSION_STATUS) return 'skipped';
  return 'planned';
}

function describeWorkoutBlocks(blocks: Block[], sport: string, profile: PerformanceProfile) {
  return blocks.map((block) => {
    const meta = getTempoZoneMeta(block.zone);
    const target: WorkoutTarget | null = block.targetType && block.targetLow !== null && block.targetHigh !== null
      ? { metric: block.targetType as WorkoutTarget['metric'], mode: block.targetMode === 'relative' ? 'relative' : 'absolute', reference: block.targetReference as WorkoutTargetReference | null, low: Number(block.targetLowDecimal ?? block.targetLow), high: Number(block.targetHighDecimal ?? block.targetHigh) }
      : null;
    return {
      id: block.id,
      label: block.kind === 'pause' ? 'Pause' : `${meta.label} ${meta.name}`,
      kind: block.kind,
      zone: block.zone,
      durationSec: block.durationSec,
      reps: block.reps,
      targetLabel: target
        ? (target.mode === 'absolute' ? formatWorkoutTarget(target) : formatResolvedWorkoutTarget(target, profile) ?? formatWorkoutTarget(target))
        : null,
      targetBasis: target?.mode === 'relative' ? formatWorkoutTarget(target) : null,
      target,
      note: block.note,
      skipped: block.skipped,
      color: meta.solid,
      tint: meta.tint,
    };
  });
}

export function createAthleteService({ db = prisma, now = () => new Date() }: AthleteServiceDeps = {}) {
  /** The user's calendar day; without a zone, the server clock's local day. */
  const currentDayKey = (timeZone?: string) => (timeZone ? todayInZone(timeZone, now()) : toDayKey(now()));

  function loadRideOverview(activity: Prisma.ActivityGetPayload<{ select: typeof detailActivity }>, execution: RideExecution | null): RideOverview | null {
    if (!execution) {
      return isFreeRideRecording(activity, null, activity.importedSessionStatus === null)
        ? { workouts: [], freeRideSec: activity.durationSec, freeRideParts: 1 } : null;
    }
    const countedDone = new Set([activity.sessionId, ...(activity.workoutLinks ?? []).map(({ sessionId }) => sessionId)]);
    return {
      workouts: rideWorkoutResults(execution).map((workout) => ({ ...workout, countedDone: countedDone.has(workout.sessionId) })),
      freeRideSec: freeRideSeconds(execution),
      freeRideParts: execution.segments.filter((segment) => segment.kind === 'free').length,
    };
  }

  function mapSessionSummary(session: {
    id: number;
    title: string;
    summary: string | null;
    sport: string;
    date: Date;
    timeLabel: string | null;
    status: string;
    source?: string | null;
    adjusted: boolean;
    plannedBaselineJson?: string | null;
    blocks: Array<{
      id: number;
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
    }>;
    rideWorkoutLink?: { riddenSec: number; activity: Prisma.ActivityGetPayload<{ select: typeof detailActivity }> } | null;
    activity?: {
      id?: number;
      sessionId?: number;
      importTitle?: string | null;
      recordedWith?: string | null;
      startedAt?: Date | null;
      tss: number | null;
      durationSec?: number;
      distanceMeters?: number | null;
      rpe?: number | null;
      notes?: string | null;
      metricsSource?: string;
      zoneDistributionJson?: string | null;
      rideExecutionJson?: string | null;
    } | null;
  }, options: { ftpWatts?: number | null; timeZone?: string } = {}) {
    const link = session.rideWorkoutLink;
    const ride = session.activity ?? link?.activity ?? null;
    const activity = link && !session.activity
      ? { ...link.activity, durationSec: link.riddenSec, tss: null, distanceMeters: null }
      : session.activity;
    const metrics = derivePersistedWorkoutMetrics(session.blocks, session.sport, {
      ftpWatts: options.ftpWatts,
      loadBasis: activity ? 'zones' : 'planned',
    });

    const target = session.blocks
      .filter((block) => !block.skipped)
      .map((block) => normalizeWorkoutTarget({
        metric: block.targetType,
        mode: block.targetMode ?? 'absolute',
        reference: block.targetReference ?? null,
        low: block.targetLowDecimal ?? block.targetLow,
        high: block.targetHighDecimal ?? block.targetHigh,
      }))
      .find((candidate) => candidate !== null);

    const status = getSessionDisplayStatus({ ...session, activity });
    const execution = readRideExecution(ride?.rideExecutionJson, ride?.durationSec);
    const isFreeRide = Boolean(ride) && session.source === 'activity-import' && isFreeRideRecording(ride!, execution, true);
    const startTime = ride?.recordedWith === 'ride' && ride.startedAt
      ? new Intl.DateTimeFormat('en-GB', { timeZone: options.timeZone ?? 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ride.startedAt)
      : session.timeLabel;
    const rideDate = ride?.recordedWith === 'ride' && ride.startedAt
      ? fromDayKey(dayKeyInZone(ride.startedAt, options.timeZone ?? 'UTC'))
      : null;
    const isImportedActivity = ['file-import', 'strava-import'].includes(activity?.metricsSource ?? '');
    // Done: the load it recorded, or none. Not done: the plan's load.
    const shownTss = activity ? link ? null : recordedTss(activity) : metrics.tss;

    return {
      id: session.id,
      title: !link && ride?.recordedWith === 'ride' ? ride.importTitle || session.title : session.title,
      summary: session.summary,
      sport: session.sport,
      date: session.date,
      rideDate,
      timeLabel: startTime,
      isFreeRide,
      status,
      hasSteps: hasExecutionSteps(session.blocks),
      targetLabel: target ? formatWorkoutTarget(target) : null,
      durationSec: metrics.durationSec,
      tss: shownTss,
      loadAvailable: shownTss !== null,
      recordedDurationSec: isImportedActivity
        ? activity?.durationSec ?? null
        : null,
      activityDurationSec: activity?.durationSec ?? null,
      distanceMeters: activity?.distanceMeters ?? null,
      activityDistanceMeters: activity?.distanceMeters ?? null,
      activityRpe: activity?.rpe ?? null,
      activityTss: activity?.tss ?? null,
      activityNotes: activity?.notes ?? null,
      metricsSource: activity?.metricsSource ?? null,
      blockCount: session.blocks.length,
    };
  }

  async function loadAthleteIdentity(userId: number) {
    return db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        performanceProfileJson: true,
      },
    });
  }

  return {
    async loadHomeDashboard(userId: number, { timeZone = 'UTC' }: { timeZone?: string } = {}) {
      const athlete = await db.user.findUnique({
        where: { id: userId },
        select: {
          onboardedAt: true,
          performanceProfileJson: true,
          stravaConnection: { select: { id: true } },
          activities: {
            where: { ...APP_RECORDED_ACTIVITY_WHERE, session: { athleteId: userId, sport: RIDE_SPORT } },
            orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
            take: 3,
            select: {
              id: true, sessionId: true, importTitle: true, completedAt: true, durationSec: true,
              traceJson: true, rideExecutionJson: true, recordedWith: true, stravaPostActivityId: true, stravaPostUploadId: true,
              session: { select: { title: true } },
            },
          },
        },
      });
      if (!athlete) return null;

      const profile = parsePerformanceProfileJson(athlete.performanceProfileJson);
      const [lastWorkoutRide, backfilled] = await Promise.all([
        athlete.activities.length ? findLastWorkoutRide(db, userId, profile) : null,
        backfillActivityTraces(db, userId, athlete.activities.filter(({ traceJson }) => traceJson === null).map(({ id }) => id)),
      ]);
      const rideAgain = lastWorkoutRide && {
        ...lastWorkoutRide.card,
        day: dayKeyInZone(lastWorkoutRide.completedAt, timeZone),
      };
      const library = await db.session.findMany({
        where: {
          ...ownedWorkoutWhere(userId),
          ...(lastWorkoutRide ? { id: { notIn: lastWorkoutRide.excludedIds } } : {}),
        },
        include: { blocks: { orderBy: { sortOrder: 'asc' } } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        take: 4,
      });

      const firstRide = athlete.activities.length === 0;
      const community = firstRide || (!rideAgain && library.length === 0) ? await createCommunityService({ db }).listWorkouts(userId, 4) : [];
      const stravaConnected = Boolean(athlete.stravaConnection);
      return {
        needsOnboarding: athlete.onboardedAt === null,
        firstRide,
        rideAgain,
        ftpWatts: profile.cycling.ftpWatts,
        stravaConnected,
        workouts: library.map((workout) => ({
          ...toOwnedWorkoutCard(workout, profile),
          day: dayKeyInZone(workout.updatedAt, timeZone),
          edited: workout.updatedAt.getTime() > workout.createdAt.getTime(),
        })),
        community: community.map((workout) => ({
          ...toCommunityWorkoutCard(workout, profile),
          day: workout.publishedAt ? dayKeyInZone(workout.publishedAt, timeZone) : null,
        })),
        recentActivities: athlete.activities.map((activity) => {
          const execution = readRideExecution(activity.rideExecutionJson, activity.durationSec);
          const strava = !stravaConnected ? null
            : activity.stravaPostActivityId ? { kind: 'posted' as const, url: stravaActivityUrl(activity.stravaPostActivityId) }
            : activity.stravaPostUploadId ? { kind: 'processing' as const }
            : activity.recordedWith === 'live' ? null : { kind: 'ready' as const };
          return {
            id: activity.id,
            sessionId: activity.sessionId,
            title: activity.importTitle || activity.session.title,
            day: dayKeyInZone(activity.completedAt, timeZone),
            durationSec: activity.durationSec,
            trace: parseActivityTrace(activity.traceJson) ?? backfilled.get(activity.id) ?? null,
            bands: execution ? rideReviewBands(execution) : [],
            strava,
          };
        }),
      };
    },

    async loadActivityFeed(userId: number, filters: ActivityFilters = parseActivityFilters({})) {
      const athlete = await loadAthleteIdentity(userId);
      if (!athlete) {
        return null;
      }
      // Search the recording and every workout ridden using a case-insensitive substring.
      const scope = Prisma.sql`
        FROM "Activity" a JOIN "Session" s ON s."id" = a."sessionId"
        WHERE a."athleteId" = ${userId} AND s."athleteId" = ${userId}
          AND ${appRecordedActivitySql('a')} AND s."sport" = ${RIDE_SPORT}
          AND (CASE WHEN ${filters.query}::text = '' THEN TRUE ELSE (
            strpos(lower(s."title"), lower(${filters.query}::text)) > 0
            OR strpos(lower(COALESCE(a."importTitle", '')), lower(${filters.query}::text)) > 0
            OR EXISTS (
              SELECT 1 FROM "ActivityWorkoutLink" awl JOIN "Session" ws ON ws."id" = awl."sessionId"
              WHERE awl."activityId" = a."id" AND ws."athleteId" = ${userId}
                AND strpos(lower(ws."title"), lower(${filters.query}::text)) > 0
            )
            -- Only rides whose stored text contains the words are parsed, so a search never casts every recording.
            OR CASE WHEN strpos(lower(COALESCE(a."rideExecutionJson", '')), lower(${filters.query}::text)) > 0
              THEN EXISTS (
                SELECT 1 FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(a."rideExecutionJson"::jsonb -> 'segments') = 'array'
                    THEN a."rideExecutionJson"::jsonb -> 'segments' ELSE '[]'::jsonb END
                ) part
                WHERE part ->> 'kind' = 'workout' AND strpos(lower(part ->> 'title'), lower(${filters.query}::text)) > 0
              )
              ELSE FALSE END
          ) END)
      `;
      return db.$transaction(async (tx) => {
        const [summary] = await tx.$queryRaw<Array<{ count: bigint; durationSec: bigint; tss: bigint; unknownLoad: bigint }>>(Prisma.sql`
          SELECT COUNT(*) AS count, COALESCE(SUM(a."durationSec"), 0) AS "durationSec",
            COALESCE(SUM(a."tss"), 0) AS tss, COALESCE(SUM(CASE WHEN a."tss" IS NULL THEN 1 ELSE 0 END), 0) AS "unknownLoad" ${scope}
        `);
        const count = Number(summary.count);
        const totalPages = Math.max(1, Math.ceil(count / ACTIVITY_PAGE_SIZE));
        const page = Math.min(filters.page, totalPages);
        const matches = await tx.$queryRaw<Array<{ id: number }>>(Prisma.sql`
          SELECT a."id" ${scope} ORDER BY a."completedAt" DESC, a."id" DESC
          LIMIT ${ACTIVITY_PAGE_SIZE} OFFSET ${(page - 1) * ACTIVITY_PAGE_SIZE}
        `);
        const activities = await tx.activity.findMany({
          where: { id: { in: matches.map((match) => match.id) }, athleteId: userId },
          orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
          select: {
            id: true,
            sessionId: true,
            importTitle: true,
            importedSessionStatus: true,
            completedAt: true,
            durationSec: true,
            distanceMeters: true,
            tss: true,
            metricsSource: true,
            zoneDistributionJson: true,
            recordedWith: true,
            traceJson: true,
            notes: true,
            stravaPostActivityId: true,
            segmentsJson: true,
            rideExecutionJson: true,
            session: { select: { title: true, sport: true } },
          },
        });
        return {
          ftpWatts: parsePerformanceProfileJson(athlete.performanceProfileJson).cycling.ftpWatts,
          athlete: {
            id: athlete.id,
            name: athlete.name ?? '',
          },
          count,
          page,
          totalPages,
          totals: { durationSec: Number(summary.durationSec), tss: Number(summary.tss), unknownLoad: Number(summary.unknownLoad) },
          activities: activities.map((activity) => {
            const execution = readRideExecution(activity.rideExecutionJson, activity.durationSec);
            const rideStructure = summarizeRideStructure(execution);
            return {
              id: activity.id,
              sessionId: activity.sessionId,
              title: activity.importTitle || activity.session.title,
              completedAt: activity.completedAt,
              durationSec: activity.durationSec,
              distanceMeters: activity.distanceMeters,
              tss: recordedTss(activity),
              notes: activity.notes,
              stravaPostActivityId: activity.stravaPostActivityId,
              trace: parseActivityTrace(activity.traceJson),
              needsTrace: activity.traceJson === null,
              recordedZone: activity.importedSessionStatus === null && isFreeRideRecording(activity, execution, true)
                ? dominantRecordedZone(parseActivitySegments(activity.segmentsJson)) : null,
              rideBands: execution ? rideReviewBands(execution).map((band, index) => {
                const segment = execution.segments[index];
                return segment.kind === 'workout' && segment.counted === false ? { ...band, title: 'Workout segment' } : band;
              }) : [],
              segments: rideStructure?.segments ?? parseActivitySegments(activity.segmentsJson),
            };
          }),
        };
      }).then((feed) => ({
        ...feed,
        // Cards without a trace show their block bar; the caller fills these after the response with `fillActivityTraces`.
        missingTraceIds: feed.activities.filter((activity) => activity.needsTrace).map((activity) => activity.id).slice(0, MAX_TRACE_FILLS),
      }));
    },

    /** Saves card traces for activities that have none, off the render path. */
    fillActivityTraces(userId: number, activityIds: number[]) {
      return backfillActivityTraces(db, userId, activityIds.slice(0, MAX_TRACE_FILLS));
    },

    /** The given sessions that are the athlete's own scheduled or started sessions; others are omitted. */
    async listRideSessionStates(userId: number, sessionIds: number[]): Promise<Array<{ id: number; title: string; status: 'planned' | 'skipped' | 'completed' }>> {
      if (sessionIds.length === 0) return [];
      const sessions = await db.session.findMany({
        where: { id: { in: sessionIds }, athleteId: userId, OR: [{ date: { not: null } }, { source: STARTED_WORKOUT_SOURCE }] },
        select: { id: true, title: true, status: true, activity: { select: { id: true } }, rideWorkoutLink: { select: { activityId: true } } },
      });
      return sessions.map((session) => ({ id: session.id, title: session.title, status: rideSessionState(session) }));
    },

    async loadSessionDetail(userId: number, sessionId: number, { timeZone, includeUnsaved = false }: { timeZone?: string; includeUnsaved?: boolean } = {}) {
      if (!Number.isInteger(sessionId) || sessionId <= 0) {
        return null;
      }

      const athlete = await loadAthleteIdentity(userId);
      if (!athlete) {
        return null;
      }

      const session = await db.session.findUnique({
        where: { id: sessionId },
        include: {
          athlete: {
            select: {
              id: true,
              name: true,
            },
          },
          blocks: {
            orderBy: { sortOrder: 'asc' },
          },
          // Only what this result reads; recorded samples stay in the database.
          activity: { select: detailActivity },
          rideWorkoutLink: { select: { riddenSec: true, previousDate: true, activity: { select: detailActivity } } },
        },
      });

      // Sessions in other sports predate the cycling refocus and are not shown.
      if (!session || session.athleteId !== userId || !session.athlete || !isRideSport(session.sport)) {
        return null;
      }

      const unsaved = isUnsavedStartedWorkout(session);
      const today = fromDayKey(currentDayKey(timeZone));
      const date = session.date ?? (unsaved && includeUnsaved ? today : null);
      if (!date) return null;

      const activity = session.activity ?? session.rideWorkoutLink?.activity ?? null;
      // Imported, hand-logged and Strava-downloaded activities predate the trainer refocus and are hidden.
      if (activity && !isAppRecordedActivity(activity)) return null;
      const profile = parsePerformanceProfileJson(athlete.performanceProfileJson);
      const summary = mapSessionSummary({ ...session, date }, { ftpWatts: profile.cycling.ftpWatts, timeZone });
      const execution = readRideExecution(activity?.rideExecutionJson, activity?.durationSec);
      const editor = createSessionEditorDraftFromPersisted(activity ? 'actual' : 'planned', {
        ...session,
        scheduledDate: date,
        blocks: session.blocks,
      });

      return {
        athlete: {
          id: session.athlete.id,
          name: session.athlete.name ?? '',
        },
        /** The signed-in athlete's parsed Profile, for server callers that resolve targets. Server only: pass derived values, never this object, to client components. */
        performanceProfile: profile,
        session: {
          ...summary,
          workoutTitle: session.title,
          activityTitle: activity?.importTitle || session.title,
          activitySessionId: activity?.sessionId ?? null,
          wholeRideDurationSec: activity?.durationSec ?? null,
          wholeRideTss: activity ? recordedTss(activity) : null,
          rideExecution: execution,
          rideOverview: activity ? loadRideOverview(activity, execution) : null,
          /** A recorded ride whose trace the page fills after the response. */
          missingTraceId: activity?.recordedWith === 'ride' && activity.traceJson === null ? activity.id : null,
          source: session.source,
          unsaved,
          deletableActivity: activity
            ? {
                id: activity.id,
                restoresWorkout: !isActivityOnlySession(session, activity.importedSessionStatus),
                ...(activity._count?.workoutLinks > 0 ? { rideTitle: activity.importTitle || session.title } : {}),
                ...(session.rideWorkoutLink && session.rideWorkoutLink.previousDate === null ? { leavesSession: true } : {}),
              }
            : null,
          recordedRideId: activity?.id ?? null,
          notes: activity?.notes ?? session.athleteNotes ?? '',
          activityId: activity?.id ?? null,
          editor,
          blocks: describeWorkoutBlocks(session.blocks, session.sport, profile),
        },
      };
    },
  };
}

/** A started copy keeps the prescription; its IDs and completion fields can differ. */
function ridePrescriptionKey({ sport, title, summary, sportMetricsJson, blocks }: OwnedWorkoutRecord) {
  return workoutContentKey(createSessionEditorDraftFromPersisted('create', {
    sport, title, summary, sportMetricsJson,
    blocks: blocks.map((block) => ({ ...block, id: null })),
  }));
}

/**
 * Find the latest repeatable workout independently of the three recent cards.
 * Scan candidate records in batches because older recordings store their workout
 * qualification in the execution JSON.
 */
async function findLastWorkoutRide(db: typeof prisma, userId: number, profile: PerformanceProfile) {
  const take = 20;
  let cursor: { id: number } | undefined;
  while (true) {
    const rides = await db.activity.findMany({
      where: { athleteId: userId, session: workoutRideSessionWhere(userId) },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      ...(cursor ? { cursor, skip: 1 } : {}),
      take,
      select: {
        ...workoutRideActivitySelect,
        id: true,
        session: { include: { blocks: { orderBy: { sortOrder: 'asc' } } } },
      },
    });
    const ride = rides.find((activity) => isWorkoutRide(activity, activity.session.source));
    if (ride) {
      const card = toOwnedWorkoutCard(ride.session, profile);
      const excludedIds = [card.id];
      if (ride.session.source === STARTED_WORKOUT_SOURCE) {
        const originId = await findStartedWorkoutOrigin(db, userId, card.id);
        // Older copies can outlive their start pointer. Without one, only hide
        // a unique content match so distinct saved copies stay in the library.
        const matches = await db.session.findMany({
          where: { ...ownedWorkoutWhere(userId), ...(originId === null ? { title: card.title } : { id: originId }) },
          include: { blocks: { orderBy: { sortOrder: 'asc' } } },
        });
        const contentKey = ridePrescriptionKey(ride.session);
        const equivalent = matches.filter((workout) => ridePrescriptionKey(workout) === contentKey);
        if (equivalent.length === 1) excludedIds.push(equivalent[0].id);
      }
      return { card, excludedIds, completedAt: ride.completedAt };
    }
    if (rides.length < take) return null;
    cursor = { id: rides[rides.length - 1].id };
  }
}

const MAX_START_POINTERS = 2048;
const MAX_REPLAY_DEPTH = 256;
const WORKOUT_START_PREFIX = 'start:workout:';
const REPLAY_START_PREFIX = 'start:replay:';

/** A repeat points to the saved session it copied, which may in turn be a repeat. */
async function findStartedWorkoutOrigin(db: typeof prisma, userId: number, startedId: number) {
  const rows = await db.placementRequest.findMany({
    where: {
      userId,
      OR: [{ requestKey: { startsWith: WORKOUT_START_PREFIX } }, { requestKey: { startsWith: REPLAY_START_PREFIX } }],
    },
    select: { requestKey: true, sessionIdsJson: true },
    orderBy: { id: 'desc' },
    take: MAX_START_POINTERS,
  });
  const pointers = new Map(rows.map(({ requestKey, sessionIdsJson }) => [sessionIdsJson, requestKey]));
  const visited = new Set<number>();
  let id = startedId;
  for (let depth = 0; depth < MAX_REPLAY_DEPTH && !visited.has(id); depth++) {
    visited.add(id);
    const pointer = pointers.get(JSON.stringify([id]));
    if (!pointer) break;
    const replay = pointer.startsWith(REPLAY_START_PREFIX);
    const sourceId = Number(pointer.slice(replay ? REPLAY_START_PREFIX.length : WORKOUT_START_PREFIX.length));
    if (!Number.isSafeInteger(sourceId) || sourceId <= 0) break;
    if (!replay) return sourceId;
    id = sourceId;
  }
  return null;
}

export const athleteService = createAthleteService();

/** Most card traces built per request: each reads the activity's full telemetry. */
const MAX_TRACE_FILLS = 12;

async function backfillActivityTraces(db: typeof prisma, userId: number, activityIds: number[]) {
  const traces = new Map<number, ReturnType<typeof buildActivityTrace>>();
  if (!activityIds.length) return traces;
  try {
    const rows = await db.activity.findMany({
      where: { id: { in: activityIds.slice(0, MAX_TRACE_FILLS) }, athleteId: userId, traceJson: null },
      select: { id: true, durationSec: true, telemetryJson: true },
    });
    if (!rows.length) return traces;
    for (const row of rows) {
      const telemetry = parseActivityTelemetry(row.telemetryJson);
      traces.set(row.id, telemetry ? buildActivityTrace(telemetry.points, row.durationSec) : null);
    }
    // One write for the batch. A JSON null marks an activity with no chartable power or HR, or no telemetry at all,
    // so it is never read again. This cached projection does not change the activity's edit version.
    const ids = [...traces.keys()];
    const values = ids.map((id) => JSON.stringify(traces.get(id) ?? null));
    await db.$executeRaw`UPDATE "Activity" AS a SET "traceJson" = v.trace
      FROM unnest(${ids}::int[], ${values}::text[]) AS v(id, trace)
      WHERE a."id" = v.id AND a."athleteId" = ${userId} AND a."traceJson" IS NULL`;
  } catch (error) {
    console.error('Could not fill activity card traces', error);
  }
  return traces;
}
