import { Prisma, type Block } from '@prisma/client';
import { hasExecutionSteps } from './athlete-execution.ts';
import { prisma } from './prisma.ts';
import { derivePersistedWorkoutMetrics } from './workout-block-metrics.ts';
import { getTempoZoneMeta } from './tempo-blocks.ts';
import { parseActivitySegments, parseActivityTelemetry } from './activity-metrics.ts';
import { parsePerformanceProfileJson, type PerformanceProfile } from './performance-profile.ts';
import { formatResolvedWorkoutTarget, formatWorkoutTarget } from './workout-target-resolution.ts';
import { normalizeWorkoutTarget, type WorkoutTarget, type WorkoutTargetReference } from './workout-targets.ts';
import { homeActivityReadout } from './home-summary.ts';
import { recordedTss } from './session-load.ts';
import { createSessionEditorDraftFromPersisted } from './session-editor.ts';
import { isUnsavedStartedWorkout, STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { fromDayKey, toDayKey, toDayKeyAtOffset } from './day-key.ts';
import { dayKeyInZone, todayInZone } from './user-time.ts';
import { DELETABLE_METRICS_SOURCES, isActivityOnlySession, isLegacyImportSource } from './activity-source.ts';
import { ACTIVITY_PAGE_SIZE, parseActivityFilters, type ActivityFilters } from './activity-navigation.ts';
import { describeActivitySource, IMPORTED_METRICS_SOURCES, type ActivitySourceGroup } from './activity-source.ts';
import { getSessionDisplayStatus, SKIPPED_SESSION_STATUS } from './athlete-session-status-service.ts';
import { freeRideSeconds, readRideExecution, rideWorkoutResults, summarizeRideStructure, type RideExecution } from './ride/ride-execution.ts';

import { buildActivityTrace, isFreeRideRecording, dominantRecordedZone, parseActivityTrace, rideReviewBands, type RideOverview } from './activity-review.ts';

const detailActivity = {
  id: true, sessionId: true, importTitle: true, importedSessionStatus: true, recordedWith: true,
  tss: true, durationSec: true, distanceMeters: true, rpe: true, notes: true, metricsSource: true,
  zoneDistributionJson: true, rideExecutionJson: true, traceJson: true,
  workoutLinks: { select: { sessionId: true } },
  _count: { select: { workoutLinks: true } }, updatedAt: true, startedAt: true, completedAt: true, sourceTimezoneOffsetMinutes: true,
} satisfies Prisma.ActivitySelect;

type AthleteServiceDeps = {
  db?: typeof prisma;
  now?: () => Date;
};

function utcDayKey(date: Date) { return date.toISOString().slice(0, 10); }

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
        ? (target.mode === 'absolute' ? formatWorkoutTarget(target, sport) : formatResolvedWorkoutTarget(target, profile, sport) ?? formatWorkoutTarget(target, sport))
        : null,
      targetBasis: target?.mode === 'relative' ? formatWorkoutTarget(target, sport) : null,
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
      targetLabel: target ? formatWorkoutTarget(target, session.sport) : null,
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
    async loadHomeDashboard(userId: number, { timeZone }: { timeZone?: string } = {}) {
      const todayKey = currentDayKey(timeZone);
      const athlete = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          onboardedAt: true,
          activities: {
            where: { session: { athleteId: userId } },
            orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
            take: 5,
            select: {
              id: true, sessionId: true, importTitle: true, completedAt: true, durationSec: true,
              tss: true, metricsSource: true, zoneDistributionJson: true, recordedWith: true,
              externalSource: true, traceJson: true, sourceTimezoneOffsetMinutes: true,
              session: { select: { title: true, sport: true } },
            },
          },
        },
      });

      if (!athlete) {
        return null;
      }

      return {
        athlete: { id: athlete.id, name: athlete.name ?? '' },
        needsOnboarding: athlete.onboardedAt === null,
        todayKey,
        recentActivities: athlete.activities.map((activity) => {
          const source = describeActivitySource(activity);
          const trace = parseActivityTrace(activity.traceJson);
          const hasPower = trace?.power?.some((value) => value !== null);
          const hasHeartRate = trace?.heartRate?.some((value) => value !== null);
          const day = isLegacyImportSource(activity.metricsSource) && activity.sourceTimezoneOffsetMinutes != null
            ? toDayKeyAtOffset(activity.completedAt, activity.sourceTimezoneOffsetMinutes)
            : source.group === 'manual' || !timeZone ? utcDayKey(activity.completedAt) : dayKeyInZone(activity.completedAt, timeZone);
          return {
            ...homeActivityReadout(activity),
            day,
            sport: activity.session.sport,
            source: source.kind === 'strava' ? 'Imported activity' : source.kind === 'file' ? 'Imported file' : source.label,
            trace: trace && (hasPower || hasHeartRate) ? { ...trace, power: hasPower ? trace.power : null } : null,
          };
        }),
      };
    },

    async loadActivityFeed(userId: number, filters: ActivityFilters = parseActivityFilters({})) {
      const athlete = await loadAthleteIdentity(userId);
      if (!athlete) {
        return null;
      }
      // PostgreSQL: camelCase Prisma columns must stay quoted; the name filter is a case-insensitive substring match
      // on the session title and the name a matched import is shown with.
      // The source group mirrors `describeActivitySource`.
      const sourceGroup = Prisma.sql`CASE
        WHEN a."recordedWith" IS NOT NULL THEN 'recorded'
        WHEN a."metricsSource" IN (${Prisma.join([...IMPORTED_METRICS_SOURCES])}) OR a."externalSource" = 'STRAVA' THEN 'imported'
        ELSE 'manual' END`;
      const unsourcedScope = Prisma.sql`
        FROM "Activity" a JOIN "Session" s ON s."id" = a."sessionId"
        WHERE a."athleteId" = ${userId} AND s."athleteId" = ${userId}
          AND (${filters.sport}::text IS NULL OR s."sport" = ${filters.sport}::text)
          AND (CASE WHEN ${filters.query}::text = '' THEN TRUE ELSE (
            strpos(lower(s."title"), lower(${filters.query}::text)) > 0
            OR strpos(lower(COALESCE(a."importTitle", '')), lower(${filters.query}::text)) > 0
            OR EXISTS (
              SELECT 1 FROM "ActivityWorkoutLink" awl JOIN "Session" ws ON ws."id" = awl."sessionId"
              WHERE awl."activityId" = a."id" AND ws."athleteId" = ${userId}
                AND strpos(lower(ws."title"), lower(${filters.query}::text)) > 0
            )
            -- Only rides whose stored text contains the words are parsed, so a search never casts every recording.
            OR CASE WHEN a."recordedWith" = 'ride' AND strpos(lower(COALESCE(a."rideExecutionJson", '')), lower(${filters.query}::text)) > 0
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
      const scope = Prisma.sql`${unsourcedScope} AND (${filters.source}::text IS NULL OR ${sourceGroup} = ${filters.source}::text)`;
      return db.$transaction(async (tx) => {
        // Counts per source ignore the source filter, so every source chip shows what it would show.
        const groups = await tx.$queryRaw<Array<{ source: ActivitySourceGroup; count: bigint }>>(Prisma.sql`
          SELECT ${sourceGroup} AS source, COUNT(*) AS count ${unsourcedScope} GROUP BY 1
        `);
        const sourceCounts: Record<ActivitySourceGroup, number> = { recorded: 0, imported: 0, manual: 0 };
        for (const group of groups) sourceCounts[group.source] = Number(group.count);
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
            startedAt: true,
            sourceTimezoneOffsetMinutes: true,
            durationSec: true,
            distanceMeters: true,
            tss: true,
            metricsSource: true,
            zoneDistributionJson: true,
            recordedWith: true,
            externalSource: true,
            traceJson: true,
            notes: true,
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
          sourceCounts,
          activities: activities.map((activity) => {
            const execution = readRideExecution(activity.rideExecutionJson, activity.durationSec);
            const rideStructure = summarizeRideStructure(execution);
            return {
              id: activity.id,
              sessionId: activity.sessionId,
              title: activity.importTitle || activity.session.title,
              plannedTitle: activity.importedSessionStatus === null ? null : activity.session.title,
              sport: activity.session.sport,
              completedAt: activity.completedAt,
              startedAt: activity.startedAt,
              sourceTimezoneOffsetMinutes: activity.sourceTimezoneOffsetMinutes,
              durationSec: activity.durationSec,
              distanceMeters: activity.distanceMeters,
              tss: recordedTss(activity),
              loadAvailable: recordedTss(activity) !== null,
              metricsSource: activity.metricsSource,
              source: describeActivitySource(activity),
              notes: activity.notes,
              trace: parseActivityTrace(activity.traceJson),
              needsTrace: activity.traceJson == null && (activity.metricsSource === 'file-import' || activity.metricsSource === 'strava-import'),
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

    /** Saves card traces for imported activities that have none, off the render path. */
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

      if (!session || session.athleteId !== userId || !session.athlete) {
        return null;
      }

      const unsaved = isUnsavedStartedWorkout(session);
      const today = fromDayKey(currentDayKey(timeZone));
      const date = session.date ?? (unsaved && includeUnsaved ? today : null);
      if (!date) return null;

      const activity = session.activity ?? session.rideWorkoutLink?.activity ?? null;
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
          /** An imported activity whose card trace is not saved yet; the page fills it after the response. */
          missingTraceId: activity && activity.traceJson == null && ['file-import', 'strava-import'].includes(activity.metricsSource) ? activity.id : null,
          source: session.source,
          unsaved,
          deletableActivity: activity && (DELETABLE_METRICS_SOURCES as readonly string[]).includes(activity.metricsSource)
            ? {
                id: activity.id,
                restoresPlan: !isActivityOnlySession(session, activity.importedSessionStatus),
                ...(activity._count?.workoutLinks > 0 ? { rideTitle: activity.importTitle || session.title } : {}),
                ...(session.rideWorkoutLink && session.rideWorkoutLink.previousDate === null ? { leavesSession: true } : {}),
              }
            : null,
          importedActivityId: activity && ['file-import', 'strava-import'].includes(activity.metricsSource)
            ? activity.id
            : null,
          notes: activity?.notes ?? session.athleteNotes ?? '',
          activityId: activity?.id ?? null,
          activityUpdatedAt: activity?.updatedAt ?? null,
          activityStartedAt: activity?.startedAt ?? null,
          activityCompletedAt: activity?.completedAt ?? null,
          activityTimezoneOffsetMinutes: activity?.sourceTimezoneOffsetMinutes ?? null,
          editor,
          blocks: describeWorkoutBlocks(session.blocks, session.sport, profile),
        },
      };
    },
  };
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
