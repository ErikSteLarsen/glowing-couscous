import { addDays, addMonths, differenceInCalendarDays, endOfDay, endOfMonth, endOfWeek, format, isSameDay, startOfMonth, startOfWeek } from 'date-fns';
import { Prisma, type Block } from '@prisma/client';
import { hasExecutionSteps } from './athlete-execution.ts';
import { prisma } from './prisma.ts';
import { derivePlannerSessionMetrics } from './planner-source-metrics.ts';
import { getTempoZoneMeta } from './tempo-blocks.ts';
import { buildWorkoutProfile } from './workout-profile.ts';
import { parseActivitySegments, parseActivityTelemetry } from './activity-metrics.ts';
import { parsePerformanceProfileJson, type PerformanceProfile } from './performance-profile.ts';
import { formatResolvedWorkoutTarget, formatWorkoutTarget } from './workout-target-resolution.ts';
import { normalizeWorkoutTarget, type WorkoutTarget, type WorkoutTargetReference } from './workout-targets.ts';
import { homeActivityReadout, summarizeHomeActivities } from './home-summary.ts';
import { recordedTss } from './session-load.ts';
import { createSessionEditorDraftFromPersisted } from './session-editor.ts';
import { isStartedWorkout, isUnsavedStartedWorkout, STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { plannedMetrics } from './planned-metrics.ts';
import { addDayKeys, classifyCompliance, fromDayKey, summarizeWeeks, toDayKey, toDayKeyAtOffset, type WeekSession } from './training-load.ts';
import { dayKeyInZone, endOfDayInZone, startOfDayInZone, todayInZone } from './user-time.ts';
import { parseCalendarDay } from './calendar-navigation.ts';
import { DELETABLE_METRICS_SOURCES, isActivityOnlySession, isLegacyImportSource } from './activity-source.ts';
import { canCompareActivity } from './session-comparison-service.ts';
import { MAX_PLAN_WEEKS } from './template-period.ts';
import { ACTIVITY_PAGE_SIZE, parseActivityFilters, type ActivityFilters } from './activity-navigation.ts';
import { describeActivitySource, IMPORTED_METRICS_SOURCES, type ActivitySourceGroup } from './activity-source.ts';
import { getSessionDisplayStatus, getSessionStatusAction, SKIPPED_SESSION_STATUS } from './athlete-session-status-service.ts';
import { describeRideWork, freeRideSeconds, readRideExecution, rideWorkoutResults, summarizeRideStructure, type RideExecution } from './ride/ride-execution.ts';

import { buildActivityTrace, describeRideCard, isFreeRideRecording, describeRidePlan, describeRideTime, dominantRecordedZone, parseActivityTrace, rideReviewBands, type RideOverview } from './activity-review.ts';
import { createRidePlan } from './ride/ride-plan.ts';
import { plannedWindow } from './planned-copy.ts';

/** Extra workouts counted in a ride, with the day each was planned before it moved to the ride day. */
const rideWorkoutLinks = {
  select: { sessionId: true, previousDate: true, session: { select: { title: true, date: true } } },
} satisfies Prisma.Activity$workoutLinksArgs;

const calendarActivity = {
  id: true, sessionId: true, importTitle: true, recordedWith: true, startedAt: true, tss: true, durationSec: true,
  distanceMeters: true, rpe: true, notes: true, compliancePct: true, segmentsJson: true,
  metricsSource: true, zoneDistributionJson: true, rideExecutionJson: true, workoutLinks: rideWorkoutLinks,
} satisfies Prisma.ActivitySelect;

const rideReviewActivity = {
  sessionId: true, recordedWith: true, importTitle: true, importedSessionStatus: true, durationSec: true, rideExecutionJson: true,
  workoutLinks: rideWorkoutLinks,
} satisfies Prisma.ActivitySelect;

type RideWorkoutLinkDays = Array<{ sessionId: number; previousDate: Date | null; session: { title: string; date: Date | null } }>;

/** Linked workouts that were planned on another day than the ride: session id to that day. */
function movedRideWorkouts(links: RideWorkoutLinkDays | undefined) {
  const moved = new Map<number, { title: string; plannedOn: string }>();
  for (const { sessionId, previousDate, session } of links ?? []) {
    if (!previousDate || !session.date) continue;
    const plannedOn = utcDayKey(previousDate);
    if (plannedOn !== utcDayKey(session.date)) moved.set(sessionId, { title: session.title, plannedOn });
  }
  return moved;
}

const previewActivity = {
  ...calendarActivity, ...rideReviewActivity, importedSessionStatus: true, traceJson: true,
} satisfies Prisma.ActivitySelect;
const detailActivity = {
  ...previewActivity, _count: { select: { workoutLinks: true } }, updatedAt: true, startedAt: true, completedAt: true, sourceTimezoneOffsetMinutes: true,
} satisfies Prisma.ActivitySelect;

type AthleteServiceDeps = {
  db?: typeof prisma;
  now?: () => Date;
};

function isOverdueSession(session: {
  date: Date | null;
  status: string;
  activity?: unknown;
}, today: Date) {
  return Boolean(
    session.date &&
      !session.activity &&
      session.status !== 'completed' &&
      session.status !== SKIPPED_SESSION_STATUS &&
      toDayKey(session.date) < toDayKey(today),
  );
}

function dateOnlyFromKey(day: string) { return new Date(`${day}T12:00:00.000Z`); }
function utcDayKey(date: Date) { return date.toISOString().slice(0, 10); }
function calendarDayDistance(from: string, to: string) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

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

  async function loadRideOverview(userId: number, activity: Prisma.ActivityGetPayload<{ select: typeof rideReviewActivity }>, execution: RideExecution | null): Promise<RideOverview | null> {
    if (!execution) {
      return isFreeRideRecording(activity, null, activity.importedSessionStatus === null)
        ? { workouts: [], freeRideSec: activity.durationSec, freeRideParts: 1 } : null;
    }
    const results = rideWorkoutResults(execution);
    const underHalfIds = results.filter(({ completionPct }) => completionPct !== null && completionPct < 50).map(({ sessionId }) => sessionId);
    const planned = underHalfIds.length ? await db.session.findMany({
      where: { id: { in: underHalfIds }, athleteId: userId, date: { not: null }, status: { in: ['planned', 'adjusted'] } },
      select: { id: true },
    }) : [];
    const stillPlanned = new Set(planned.map(({ id }) => id));
    const countedDone = new Set([activity.sessionId, ...(activity.workoutLinks ?? []).map(({ sessionId }) => sessionId)]);
    const moved = movedRideWorkouts(activity.workoutLinks);
    return {
      workouts: results.map((workout) => ({
        ...workout,
        countedDone: countedDone.has(workout.sessionId),
        stillPlanned: stillPlanned.has(workout.sessionId),
        plannedOn: moved.get(workout.sessionId)?.plannedOn ?? null,
      })),
      freeRideSec: freeRideSeconds(execution),
      freeRideParts: execution.segments.filter((segment) => segment.kind === 'free').length,
    };
  }

  /**
   * The latest ride in which a still planned workout was started but not counted (under half done). Rides keep no
   * link to such a workout, so the recorded steps of nearby rides are read.
   */
  async function findRideAttempt(userId: number, sessionId: number, plannedDate: Date) {
    const window = plannedWindow(utcDayKey(plannedDate));
    const rides = await db.activity.findMany({
      where: {
        athleteId: userId, recordedWith: 'ride', completedAt: window,
        // Segments store `"sessionId":<id>,` ahead of their title; the parse below confirms the match.
        rideExecutionJson: { contains: `"sessionId":${sessionId},` },
      },
      orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      take: 5,
      select: { sessionId: true, importTitle: true, recordedWith: true, durationSec: true, rideExecutionJson: true, session: { select: { date: true } } },
    });
    for (const ride of rides) {
      const execution = readRideExecution(ride.rideExecutionJson, ride.durationSec);
      const attempt = execution ? rideWorkoutResults(execution).find((workout) => workout.sessionId === sessionId && !workout.counted) : undefined;
      if (!execution || !attempt || !ride.session.date) continue;
      return {
        rideSessionId: ride.sessionId,
        rideTitle: ride.importTitle,
        freeRide: isFreeRideRecording(ride, execution, true),
        day: utcDayKey(ride.session.date),
        completionPct: attempt.completionPct,
      };
    }
    return null;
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
    rideWorkoutLink?: { riddenSec: number; compliancePct: number; activity: Prisma.ActivityGetPayload<{ select: typeof calendarActivity }> } | null;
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
      compliancePct?: number | null;
      segmentsJson?: string | null;
      metricsSource?: string;
      zoneDistributionJson?: string | null;
      rideExecutionJson?: string | null;
      workoutLinks?: RideWorkoutLinkDays;
    } | null;
  }, options: { ftpWatts?: number | null; today?: Date; timeZone?: string } = {}) {
    const link = session.rideWorkoutLink;
    const ride = session.activity ?? link?.activity ?? null;
    const activity = link && !session.activity
      ? { ...link.activity, durationSec: link.riddenSec, compliancePct: link.compliancePct, tss: null, distanceMeters: null }
      : session.activity;
    const today = options.today ?? now();
    const metrics = derivePlannerSessionMetrics(session.blocks, session.sport, {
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
    const rideStructure = summarizeRideStructure(execution);
    const rideResults = execution ? rideWorkoutResults(execution) : [];
    const counted = new Set(rideResults.filter((workout) => workout.counted).map(({ sessionId }) => sessionId));
    const rideWork = execution && counted.size ? describeRideWork(execution.segments.flatMap((segment) =>
      segment.kind === 'workout' && counted.has(segment.sessionId) ? segment.blocks : [],
    )) : null;
    const segments = activity?.segmentsJson ? parseActivitySegments(activity.segmentsJson) : metrics.segments;
    const isFreeRide = Boolean(ride) && session.source === 'activity-import' && isFreeRideRecording(ride!, execution, true);
    const startTime = !link && ride?.recordedWith === 'ride' && ride.startedAt
      ? new Intl.DateTimeFormat('en-GB', { timeZone: options.timeZone ?? 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ride.startedAt)
      : session.timeLabel;
    const planned = plannedMetrics(
      session,
      { completed: status === 'completed', metricsSource: activity?.metricsSource },
      options.ftpWatts,
    );
    const isImportedActivity = ['file-import', 'strava-import'].includes(activity?.metricsSource ?? '');
    // Done: the load it recorded, or none. Not done: the plan's load.
    const shownTss = activity ? link ? null : recordedTss(activity) : metrics.tss;

    const todayKey = toDayKey(today);
    const isOverdue = isOverdueSession({ ...session, activity }, today);
    const compliance = classifyCompliance({
      status,
      day: toDayKey(session.date),
      today: todayKey,
      plannedDurationSec: planned.durationSec,
      plannedTss: planned.tss,
      actualDurationSec: activity?.durationSec ?? null,
      actualTss: activity?.tss ?? null,
      compliancePct: activity?.compliancePct ?? null,
      metricsSource: activity?.metricsSource ?? null,
    });

    return {
      id: session.id,
      title: !link && ride?.recordedWith === 'ride' ? ride.importTitle || session.title : session.title,
      summary: session.summary,
      sport: session.sport,
      date: session.date,
      timeLabel: startTime,
      recordedZone: isFreeRide ? dominantRecordedZone(segments) : null,
      isFreeRide,
      status,
      hasSteps: hasExecutionSteps(session.blocks),
      isOverdue,
      compliance,
      plannedDurationSec: planned.durationSec,
      plannedTss: planned.tss,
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
      rideStructure,
      rideWork,
      rideTimeDetail: execution ? describeRideTime({ workouts: rideResults, freeRideSec: freeRideSeconds(execution) }) : null,
      // The ride's own card names workouts moved in from another day and any free riding around them.
      rideCardDetail: execution && !link && counted.size ? describeRideCard({
        moved: [...movedRideWorkouts(session.activity?.workoutLinks)].filter(([id]) => counted.has(id)).map(([, workout]) => workout),
        freeRideSec: freeRideSeconds(execution),
      }) : null,
      segments,
      intensityTimeline: null,
      compliancePct: activity?.compliancePct ?? null,
      actualDurationSec: activity ? (activity.durationSec ?? null) : null,
      actualTss: activity ? activity.tss : null,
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
      const today = fromDayKey(todayKey);
      const currentWeekStart = startOfWeek(today, { weekStartsOn: 1 });
      const currentWeekEnd = endOfWeek(today, { weekStartsOn: 1 });
      // Late in the week, the next few days reach into next week.
      const lookaheadEnd = endOfDay(addDays(today, 4));
      const athlete = await db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          onboardedAt: true,
          performanceProfileJson: true,
          sessions: {
            where: {
              rideWorkoutLink: { is: null },
              date: {
                gte: currentWeekStart,
                lte: lookaheadEnd > currentWeekEnd ? lookaheadEnd : currentWeekEnd,
              },
            },
            include: {
              blocks: {
                orderBy: { sortOrder: 'asc' },
              },
              activity: { select: calendarActivity },
            },
            orderBy: { date: 'asc' },
          },
          activities: {
            where: { session: { athleteId: userId } },
            orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
            take: 5,
            select: {
              id: true, sessionId: true, importTitle: true, completedAt: true, durationSec: true,
              tss: true, metricsSource: true, zoneDistributionJson: true, recordedWith: true,
              externalSource: true, traceJson: true, compliancePct: true, sourceTimezoneOffsetMinutes: true,
              session: { select: { title: true, sport: true, plannedBaselineJson: true } },
            },
          },
          events: {
            where: { eventDate: { gte: dateOnlyFromKey(todayKey) } },
            orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
            take: 1,
          },
        },
      });

      if (!athlete) {
        return null;
      }

      const ftpWatts = parsePerformanceProfileJson(athlete.performanceProfileJson).cycling.ftpWatts;

      const completedActivities = await db.activity.findMany({
        where: {
          athleteId: userId,
          // Completion times are instants, so the week is bounded in the user's zone.
          completedAt: timeZone
            ? { gte: startOfDayInZone(format(currentWeekStart, 'yyyy-MM-dd'), timeZone), lte: endOfDayInZone(format(currentWeekEnd, 'yyyy-MM-dd'), timeZone) }
            : { gte: currentWeekStart, lte: currentWeekEnd },
        },
        select: { id: true, sessionId: true, completedAt: true, durationSec: true, tss: true, metricsSource: true, zoneDistributionJson: true, rideExecutionJson: true, session: { select: { title: true } } },
        orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
      });

      const datedSessions = athlete.sessions.filter((s): s is typeof s & { date: Date } => s.date !== null);
      const sessions = datedSessions.map((session) => {
        const summary = mapSessionSummary(session, { today, ftpWatts, timeZone });
        return { ...summary, durationSec: summary.activityDurationSec ?? summary.durationSec };
      });
      const todaySessions = sessions.filter((session) => isSameDay(session.date, today));
      const nextSession = todaySessions.find((session) => session.status !== 'completed' && session.status !== SKIPPED_SESSION_STATUS);
      const weekDays = Array.from({ length: 7 }, (_, index) => {
        const day = addDays(currentWeekStart, index);
        return {
          label: format(day, 'EEE'),
          dateLabel: format(day, 'd'),
          isoDate: format(day, 'yyyy-MM-dd'),
          isToday: isSameDay(day, today),
          sessions: sessions.filter((session) => isSameDay(session.date, day)),
        };
      });
      const nextDays = Array.from({ length: 4 }, (_, index) => {
        const day = addDays(today, index + 1);
        const daySessions = sessions.filter((session) => isSameDay(session.date, day));
        return {
          label: format(day, 'EEE'),
          dateLabel: format(day, 'd'),
          isoDate: format(day, 'yyyy-MM-dd'),
          sessions: daySessions,
        };
      });

      // Scheduled structure stays independent from saved outcome values and
      // standalone imports, whose sessions exist only to host their outcomes.
      // Skipped sessions stay on the week wall but add no planned load.
      const scheduledSessions = athlete.sessions.filter((session) => session.date !== null && session.source !== 'activity-import' && !isStartedWorkout(session) && session.status !== SKIPPED_SESSION_STATUS);
      const scheduledTotals = scheduledSessions.reduce(
        (accumulator, session) => {
          const planned = mapSessionSummary({ ...session, activity: null, date: session.date! }, { today, ftpWatts });
          accumulator.durationSec += planned.durationSec;
          accumulator.tss += planned.tss ?? 0;
          return accumulator;
        },
        { count: scheduledSessions.length, durationSec: 0, tss: 0, loadUnavailableCount: 0 },
      );
      // Skipped sessions stay on the week wall but add no planned load.
      const weekTotals = sessions.filter((session) => session.date <= currentWeekEnd && session.status !== SKIPPED_SESSION_STATUS).reduce(
        (accumulator, session) => {
          accumulator.durationSec += session.durationSec;
          if (session.tss === null) accumulator.unknownLoad += 1;
          else accumulator.tss += session.tss;
          return accumulator;
        },
        { durationSec: 0, tss: 0, unknownLoad: 0 },
      );
      const upcomingEvents = athlete.events ?? [];
      return {
        athlete: {
          id: athlete.id,
          name: athlete.name ?? '',
        },
        needsOnboarding: athlete.onboardedAt === null,
        todayKey,
        nextEvent: upcomingEvents[0] ? {
          id: upcomingEvents[0].id,
          title: upcomingEvents[0].title,
          sport: upcomingEvents[0].sport,
          eventDate: utcDayKey(upcomingEvents[0].eventDate),
          daysUntil: calendarDayDistance(todayKey, utcDayKey(upcomingEvents[0].eventDate)),
          targetFinishSec: upcomingEvents[0].targetFinishSec,
        } : null,
        todaySessions,
        weekDays,
        nextDays,
        dateLabels: { today: format(today, 'EEEE, d MMMM'), shortToday: format(today, 'd\u00A0MMM'), weekNumber: format(today, 'II'), weekRange: `${format(currentWeekStart, 'd\u00A0MMM')} – ${format(currentWeekEnd, 'd\u00A0MMM')}` },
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
            compliancePct: activity.session.plannedBaselineJson ? activity.compliancePct : null,
          };
        }),
        scheduledTotals,
        completedTotals: summarizeHomeActivities(completedActivities),
        weekTotals,
      };
    },

    async loadCalendarView(userId: number, dateRef: Date | string, view: 'week' | 'month' = 'week', { timeZone }: { timeZone?: string } = {}) {
      const today = fromDayKey(currentDayKey(timeZone));
      // A yyyy-MM-dd reference is a local calendar day, never a UTC instant.
      const dayRef = parseCalendarDay(dateRef);
      const parsedReference = dayRef ? fromDayKey(dayRef) : new Date(dateRef);
      const referenceDate = Number.isNaN(parsedReference.getTime()) ? today : parsedReference;
      const resolvedView = view === 'month' ? 'month' : 'week';
      const periodStart =
        resolvedView === 'month'
          ? startOfMonth(referenceDate)
          : startOfWeek(referenceDate, { weekStartsOn: 1 });
      const queryStart =
        resolvedView === 'month'
          ? startOfWeek(periodStart, { weekStartsOn: 1 })
          : periodStart;
      const queryEnd =
        resolvedView === 'month'
          ? endOfWeek(endOfMonth(periodStart), { weekStartsOn: 1 })
          : endOfWeek(referenceDate, { weekStartsOn: 1 });

      const athlete = await db.user.findUnique({
        where: { id: userId },
        include: {
          sessions: {
            where: {
              rideWorkoutLink: { is: null },
              date: {
                gte: queryStart,
                lte: queryEnd,
              },
            },
            include: {
              blocks: {
                orderBy: { sortOrder: 'asc' },
              },
              activity: { select: calendarActivity },
            },
            orderBy: [{ date: 'asc' }, { id: 'asc' }],
          },
          events: {
            where: {
              eventDate: { gte: dateOnlyFromKey(format(queryStart, 'yyyy-MM-dd')), lte: dateOnlyFromKey(format(queryEnd, 'yyyy-MM-dd')) },
            },
            orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
          },
        },
      });

      if (!athlete) {
        return null;
      }

      const profile = parsePerformanceProfileJson(athlete.performanceProfileJson);
      const events = athlete.events ?? [];
      const eventsByDay = new Map<string, typeof events>();
      for (const event of events) {
        const key = utcDayKey(event.eventDate);
        eventsByDay.set(key, [...(eventsByDay.get(key) ?? []), event]);
      }

      const sessions = athlete.sessions
        .filter((s): s is typeof s & { date: Date } => s.date !== null)
        .map((session) => ({
          ...mapSessionSummary(session, {
            today,
            ftpWatts: profile.cycling.ftpWatts,
            timeZone,
          }),
          // Only the athlete's own open sessions can be moved from the calendar.
          canReschedule: !session.activity && session.status !== 'completed',
        }));
      const buildDay = (date: Date) => ({
        label: format(date, 'EEE'),
        dateLabel: format(date, 'd'),
        isoDate: format(date, 'yyyy-MM-dd'),
        isCurrentMonth:
          date.getMonth() === periodStart.getMonth() &&
          date.getFullYear() === periodStart.getFullYear(),
        isToday: isSameDay(date, today),
        sessions: sessions.filter((session) => isSameDay(session.date, date)),
        events: eventsByDay.get(format(date, 'yyyy-MM-dd')) ?? [],
      });
      const days =
        resolvedView === 'week'
          ? Array.from({ length: 7 }, (_, index) => buildDay(addDays(periodStart, index)))
          : [];
      const totalMonthDays =
        resolvedView === 'month' ? differenceInCalendarDays(queryEnd, queryStart) + 1 : 0;
      const weeks =
        resolvedView === 'month'
          ? Array.from({ length: totalMonthDays / 7 }, (_, weekIndex) =>
              Array.from({ length: 7 }, (_, dayIndex) => buildDay(addDays(queryStart, weekIndex * 7 + dayIndex))),
            )
          : [];

      const weekStarts: string[] = [];
      for (let weekStart = toDayKey(queryStart); weekStart <= toDayKey(queryEnd); weekStart = addDayKeys(weekStart, 7)) {
        weekStarts.push(weekStart);
      }
      const weekSessions: WeekSession[] = sessions.map((session) => ({
        day: toDayKey(session.date),
        sport: session.sport,
        plannedDurationSec: session.plannedDurationSec,
        plannedTss: session.plannedTss,
        actualDurationSec: session.actualDurationSec,
        actualTss: session.actualTss,
        compliance: session.compliance,
      }));
      const weekSummaries = summarizeWeeks(weekSessions, weekStarts);

      return {
        athlete: {
          id: athlete.id,
          name: athlete.name ?? '',
        },
        view: resolvedView,
        weekSummaries,
        period: {
          start: periodStart,
          previousStart: resolvedView === 'month' ? addMonths(periodStart, -1) : addDays(periodStart, -7),
          nextStart: resolvedView === 'month' ? addMonths(periodStart, 1) : addDays(periodStart, 7),
          label: resolvedView === 'month' ? format(periodStart, 'MMMM yyyy') : `Week of ${format(periodStart, 'd\u00A0MMM')}`,
        },
        days,
        weeks,
      };
    },

    /**
     * The athlete's own dated workouts from `start` to `end` (day keys, at most
     * 12 weeks), keyed by Calendar day, for showing what is already planned
     * beside a plan before it is added.
     */
    async loadCalendarDaySessions(userId: number, start: string, end: string) {
      const first = parseCalendarDay(start);
      const last = parseCalendarDay(end);
      if (!first || !last || last < first || differenceInCalendarDays(fromDayKey(last), fromDayKey(first)) > MAX_PLAN_WEEKS * 7) return null;
      const sessions = await db.session.findMany({
        where: { athleteId: userId, rideWorkoutLink: { is: null }, date: { gte: fromDayKey(first), lte: endOfDay(fromDayKey(last)) } },
        include: {
          blocks: { orderBy: { sortOrder: 'asc' } },
          activity: { select: calendarActivity },
        },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      });
      return sessions
        .filter((session): session is typeof session & { date: Date } => session.date !== null)
        .map((session) => {
          const summary = mapSessionSummary(session);
          return { id: session.id, day: toDayKey(session.date), title: summary.title, sport: session.sport, durationSec: summary.activityDurationSec ?? summary.durationSec };
        });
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
            compliancePct: true,
            metricsSource: true,
            zoneDistributionJson: true,
            recordedWith: true,
            externalSource: true,
            traceJson: true,
            notes: true,
            segmentsJson: true,
            rideExecutionJson: true,
            session: { select: { title: true, sport: true, plannedBaselineJson: true, blocks: { orderBy: { sortOrder: 'asc' } } } },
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
              plannedDurationSec: plannedMetrics(
                activity.session,
                { completed: true, metricsSource: activity.metricsSource },
              ).durationSec,
              completedAt: activity.completedAt,
              startedAt: activity.startedAt,
              sourceTimezoneOffsetMinutes: activity.sourceTimezoneOffsetMinutes,
              durationSec: activity.durationSec,
              distanceMeters: activity.distanceMeters,
              tss: recordedTss(activity),
              loadAvailable: recordedTss(activity) !== null,
              compliancePct: activity.compliancePct,
              metricsSource: activity.metricsSource,
              canCompare: canCompareActivity({ metricsSource: activity.metricsSource, plannedBaselineJson: activity.session.plannedBaselineJson, plannedBlockCount: activity.session.blocks.length }),
              source: describeActivitySource(activity),
              notes: activity.notes,
              trace: parseActivityTrace(activity.traceJson),
              needsTrace: activity.traceJson == null && (activity.metricsSource === 'file-import' || activity.metricsSource === 'strava-import'),
              ridePlanLine: execution ? describeRidePlan(execution) : null,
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

    async loadCalendarWorkoutPreview(userId: number, sessionId: number) {
      const session = await db.session.findUnique({
        where: { id: sessionId, athleteId: userId, date: { not: null } },
        include: {
          athlete: { select: { performanceProfileJson: true } },
          blocks: { orderBy: { sortOrder: 'asc' } },
          activity: { select: previewActivity },
          rideWorkoutLink: { select: { riddenSec: true, compliancePct: true, activity: { select: previewActivity } } },
        },
      });
      if (!session?.athlete || !session.date) return null;

      const profile = parsePerformanceProfileJson(session.athlete.performanceProfileJson);
      const ftpWatts = profile.cycling.ftpWatts;
      const blocks = describeWorkoutBlocks(session.blocks, session.sport, profile);
      const { plannedDurationSec, plannedTss } = mapSessionSummary({ ...session, date: session.date }, { ftpWatts });
      const activity = session.activity ?? session.rideWorkoutLink?.activity ?? null;
      const activityOnly = activity !== null && isActivityOnlySession(session, activity.importedSessionStatus);
      const execution = readRideExecution(activity?.rideExecutionJson, activity?.durationSec);
      const ride = activity ? await loadRideOverview(userId, activity, execution) : null;
      return {
        summary: session.summary,
        structure: buildWorkoutProfile(blocks, { sport: session.sport, profile, ftpWatts }),
        ftpWatts,
        plan: activityOnly || (activity && !plannedDurationSec) ? null : { durationSec: plannedDurationSec, tss: plannedTss },
        result: activity ? {
          activityId: activity.id,
          rideTitle: activity.recordedWith === 'ride' ? activity.importTitle : null,
          ride,
          rideBands: execution ? rideReviewBands(execution) : [],
          trace: parseActivityTrace(activity.traceJson),
          durationSec: activity.durationSec,
          tss: recordedTss(activity),
          distanceMeters: activity.distanceMeters,
          rpe: activity.rpe,
        } : null,
      };
    },

    /**
     * `includeUnsaved` also opens a started workout that has no result yet, shown as today's. `includeRideAttempt`
     * looks for a ride in which a still planned bike workout was started but not counted.
     */
    async loadSessionDetail(userId: number, sessionId: number, { timeZone, includeUnsaved = false, includeRideAttempt = false }: { timeZone?: string; includeUnsaved?: boolean; includeRideAttempt?: boolean } = {}) {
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
          rideWorkoutLink: { select: { riddenSec: true, compliancePct: true, previousDate: true, activity: { select: detailActivity } } },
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
      const summary = mapSessionSummary({ ...session, date }, { ftpWatts: profile.cycling.ftpWatts, today, timeZone });
      const previousDate = session.rideWorkoutLink?.previousDate ?? null;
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
          rideOverview: activity ? await loadRideOverview(userId, activity, execution) : null,
          /** An imported activity whose card trace is not saved yet; the page fills it after the response. */
          missingTraceId: activity && activity.traceJson == null && ['file-import', 'strava-import'].includes(activity.metricsSource) ? activity.id : null,
          /** A workout counted in a ride on another day: the day it was planned. */
          plannedOn: previousDate && utcDayKey(previousDate) !== utcDayKey(date) ? utcDayKey(previousDate) : null,
          rideAttempt: includeRideAttempt && !activity && session.date && session.sport === 'BIKING' && ['planned', 'adjusted'].includes(session.status) ? await findRideAttempt(userId, session.id, session.date) : null,
          legacyRidePlan: execution && execution.segments.some((segment) => segment.kind === 'workout' && segment.sessionId === session.id)
            && !execution.segments.some((segment) => segment.kind === 'workout' && segment.sessionId === session.id && segment.plannedSteps)
            ? createRidePlan(createSessionEditorDraftFromPersisted('planned', session).blocks, profile) : null,
          source: session.source,
          /** Started without planning it, and nothing is saved yet. */
          unsaved,
          canDelete: !activity && session.status !== 'completed',
          canReschedule: !activity && session.status !== 'completed',
          statusAction: getSessionStatusAction(session, userId),
          /** The activity the athlete can delete from this page; `restoresPlan` when it was matched to a planned workout. */
          canCompare: activity
            ? canCompareActivity({ metricsSource: activity.metricsSource, plannedBaselineJson: session.plannedBaselineJson, plannedBlockCount: session.blocks.length })
            : session.plannedBaselineJson !== null || session.blocks.length > 0,
          deletableActivity: activity && (DELETABLE_METRICS_SOURCES as readonly string[]).includes(activity.metricsSource)
            ? {
                id: activity.id,
                restoresPlan: !isActivityOnlySession(session, activity.importedSessionStatus),
                ...(activity._count?.workoutLinks > 0 ? { rideTitle: activity.importTitle || session.title } : {}),
                ...(session.rideWorkoutLink && session.rideWorkoutLink.previousDate === null ? { leavesCalendar: true } : {}),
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
