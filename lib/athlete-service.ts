import { addDays, addMonths, differenceInCalendarDays, endOfDay, endOfMonth, endOfWeek, format, isSameDay, startOfMonth, startOfWeek } from 'date-fns';
import { Prisma, type Block } from './generated/prisma/client.ts';
import { hasExecutionSteps } from './athlete-execution.ts';
import { readOverviewCardsFromPrefsJson } from './overview-preferences.ts';
import { prisma } from './prisma.ts';
import { derivePlannerSessionMetrics } from './planner-source-metrics.ts';
import { getTempoZoneMeta } from './tempo-blocks.ts';
import { buildWorkoutProfile } from './workout-profile.ts';
import { parseActivitySegments, parseActivityTelemetry } from './activity-metrics.ts';
import { bucketActivityMetric, type ActivityIntensityTimeline } from './activity-series.ts';
import { parsePerformanceProfileJson, type PerformanceProfile } from './performance-profile.ts';
import { zoneForHeartRateBpm } from './profile-training-zones.ts';
import { formatResolvedWorkoutTarget, formatWorkoutTarget } from './workout-target-resolution.ts';
import { normalizeWorkoutTarget, type WorkoutTarget, type WorkoutTargetReference } from './workout-targets.ts';
import { homeActivityReadout, summarizeHomeActivities } from './home-summary.ts';
import { recordedTss } from './session-load.ts';
import { createSessionEditorDraftFromPersisted } from './session-editor.ts';
import { isStartedWorkout, isUnsavedStartedWorkout, STARTED_WORKOUT_SOURCE } from './started-workout.ts';
import { plannedMetrics } from './planned-metrics.ts';
import { addDayKeys, classifyCompliance, fromDayKey, summarizeWeeks, toDayKey, type WeekSession } from './training-load.ts';
import { endOfDayInZone, startOfDayInZone, todayInZone } from './user-time.ts';
import { parseCalendarDay } from './calendar-navigation.ts';
import { DELETABLE_METRICS_SOURCES, isActivityOnlySession } from './activity-source.ts';
import { canCompareActivity } from './session-comparison-service.ts';
import { MAX_PLAN_WEEKS } from './template-period.ts';
import { ACTIVITY_PAGE_SIZE, parseActivityFilters, type ActivityFilters } from './activity-navigation.ts';
import { describeActivitySource, IMPORTED_METRICS_SOURCES, type ActivitySourceGroup } from './activity-source.ts';
import { getSessionDisplayStatus, getSessionStatusAction, SKIPPED_SESSION_STATUS } from './athlete-session-status-service.ts';
import { readRideExecution, summarizeRideStructure } from './ride/ride-execution.ts';

type AthleteServiceDeps = {
  db?: typeof prisma;
  now?: () => Date;
};

function buildActivityIntensityTimeline(
  activity: { metricsSource?: string; durationSec?: number; telemetryJson?: string | null },
  maxHeartRateBpm: number | null,
): ActivityIntensityTimeline | null {
  if (!['file-import', 'strava-import'].includes(activity.metricsSource ?? '') || !activity.telemetryJson) {
    return null;
  }

  const telemetry = parseActivityTelemetry(activity.telemetryJson);
  if (!telemetry) return null;

  const chart = bucketActivityMetric(telemetry.points, 'heartRate', {
    durationSec: activity.durationSec,
    maxBars: 48,
  });
  if (chart.buckets.length === 0) return null;

  const count = Math.ceil(Math.max(activity.durationSec ?? 0, chart.buckets.at(-1)?.to ?? 0) / chart.interval);
  const buckets = new Map(chart.buckets.map((bucket) => [bucket.index, bucket] as const));
  const bins = Array.from({ length: count }, (_, index) => {
    const bucket = buckets.get(index);
    return {
      index,
      from: index * chart.interval,
      to: (index + 1) * chart.interval,
      averageBpm: bucket ? Math.round(bucket.average) : null,
      minBpm: bucket ? Math.round(bucket.min) : null,
      maxBpm: bucket ? Math.round(bucket.max) : null,
      heightPercent: bucket?.heightPercent ?? null,
      zone: bucket ? zoneForHeartRateBpm(bucket.average, maxHeartRateBpm) : null,
    };
  });

  return {
    intervalSec: chart.interval,
    averageBpm: Math.round(chart.average),
    minBpm: Math.round(chart.min),
    maxBpm: Math.round(chart.max),
    maxHeartRateBpm,
    bins,
  };
}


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

function rideSessionState(session: { status: string; activity: { id: number } | null }): 'planned' | 'skipped' | 'completed' {
  if (session.activity || session.status === 'completed') return 'completed';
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
    activity?: {
      tss: number | null;
      durationSec?: number;
      distanceMeters?: number | null;
      rpe?: number | null;
      notes?: string | null;
      compliancePct?: number | null;
      segmentsJson?: string | null;
      metricsSource?: string;
      zoneDistributionJson?: string | null;
      telemetryJson?: string | null;
      rideExecutionJson?: string | null;
    } | null;
  }, options: { includeIntensityTimeline?: boolean; heartRateMaxBpm?: number | null; ftpWatts?: number | null; today?: Date } = {}) {
    const today = options.today ?? now();
    const metrics = derivePlannerSessionMetrics(session.blocks, session.sport, {
      ftpWatts: options.ftpWatts,
      loadBasis: session.activity ? 'zones' : 'planned',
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

    const status = getSessionDisplayStatus(session);
    const rideStructure = summarizeRideStructure(readRideExecution(session.activity?.rideExecutionJson, session.activity?.durationSec), session.id);
    const planned = plannedMetrics(
      session,
      { completed: status === 'completed', metricsSource: session.activity?.metricsSource },
      options.ftpWatts,
    );
    const isImportedActivity = ['file-import', 'strava-import'].includes(session.activity?.metricsSource ?? '');
    // Done: the load it recorded, or none. Not done: the plan's load.
    const shownTss = session.activity ? recordedTss(session.activity) : metrics.tss;

    const intensityTimeline = options.includeIntensityTimeline && session.activity
      ? buildActivityIntensityTimeline(session.activity, options.heartRateMaxBpm ?? null)
      : null;
    const todayKey = toDayKey(today);
    const isOverdue = isOverdueSession(session, today);
    const compliance = classifyCompliance({
      status,
      day: toDayKey(session.date),
      today: todayKey,
      plannedDurationSec: planned.durationSec,
      plannedTss: planned.tss,
      actualDurationSec: session.activity?.durationSec ?? null,
      actualTss: session.activity?.tss ?? null,
      compliancePct: session.activity?.compliancePct ?? null,
      metricsSource: session.activity?.metricsSource ?? null,
    });

    return {
      id: session.id,
      title: session.title,
      summary: session.summary,
      sport: session.sport,
      date: session.date,
      timeLabel: session.timeLabel,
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
        ? session.activity?.durationSec ?? null
        : null,
      activityDurationSec: session.activity?.durationSec ?? null,
      distanceMeters: session.activity?.distanceMeters ?? null,
      activityDistanceMeters: session.activity?.distanceMeters ?? null,
      activityRpe: session.activity?.rpe ?? null,
      activityTss: session.activity?.tss ?? null,
      activityNotes: session.activity?.notes ?? null,
      rideStructure,
      segments: session.activity?.segmentsJson
        ? parseActivitySegments(session.activity.segmentsJson)
        : metrics.segments,
      intensityTimeline,
      compliancePct: session.activity?.compliancePct ?? null,
      actualDurationSec: session.activity ? (session.activity.durationSec ?? null) : null,
      actualTss: session.activity ? session.activity.tss : null,
      metricsSource: session.activity?.metricsSource ?? null,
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
          performanceProfileJson: true,
          prefsJson: true,
          sessions: {
            where: {
              date: {
                gte: currentWeekStart,
                lte: lookaheadEnd > currentWeekEnd ? lookaheadEnd : currentWeekEnd,
              },
            },
            include: {
              blocks: {
                orderBy: { sortOrder: 'asc' },
              },
              activity: {
                select: {
                  tss: true,
                  durationSec: true,
                  distanceMeters: true,
                  rpe: true,
                  notes: true,
                  compliancePct: true,
                  segmentsJson: true,
                  metricsSource: true,
                  zoneDistributionJson: true,
                  rideExecutionJson: true,
                },
              },
            },
            orderBy: { date: 'asc' },
          },
          activities: {
            orderBy: [{ completedAt: 'desc' }, { id: 'desc' }],
            take: 4,
            select: {
              id: true,
              sessionId: true,
              completedAt: true,
              durationSec: true,
              tss: true,
              metricsSource: true,
              zoneDistributionJson: true,
              rideExecutionJson: true,
              importTitle: true,
              rpe: true,
              notes: true,
              session: { select: { title: true, sport: true } },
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
      const overviewCards = readOverviewCardsFromPrefsJson(athlete.prefsJson);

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
      const sessions = datedSessions.map((session) => ({
        ...mapSessionSummary(session, { today, ftpWatts }),
        ...(session.activity ? { durationSec: session.activity.durationSec } : {}),
      }));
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
        overviewCards,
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
        lastActivity: athlete.activities[0]
          ? {
              ...homeActivityReadout(athlete.activities[0]),
              sport: athlete.activities[0].session.sport,
              rpe: athlete.activities[0].rpe,
              notes: athlete.activities[0].notes,
            }
          : null,
        trend: athlete.activities
          .slice()
          .reverse()
          .map(homeActivityReadout),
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
              date: {
                gte: queryStart,
                lte: queryEnd,
              },
            },
            include: {
              blocks: {
                orderBy: { sortOrder: 'asc' },
              },
              activity: {
                select: {
                  tss: true,
                  compliancePct: true,
                  segmentsJson: true,
                  metricsSource: true,
                  zoneDistributionJson: true,
                  durationSec: true,
                  distanceMeters: true,
                  telemetryJson: resolvedView === 'week',
                  rideExecutionJson: true,
                },
              },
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
            includeIntensityTimeline: resolvedView === 'week',
            heartRateMaxBpm: profile.heartRateMaxBpm,
            ftpWatts: profile.cycling.ftpWatts,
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
        where: { athleteId: userId, date: { gte: fromDayKey(first), lte: endOfDay(fromDayKey(last)) } },
        include: {
          blocks: { orderBy: { sortOrder: 'asc' } },
          activity: { select: { tss: true, durationSec: true, metricsSource: true, compliancePct: true } },
        },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      });
      return sessions
        .filter((session): session is typeof session & { date: Date } => session.date !== null)
        .map((session) => {
          const summary = mapSessionSummary(session);
          return { id: session.id, day: toDayKey(session.date), title: session.title, sport: session.sport, durationSec: summary.activityDurationSec ?? summary.durationSec };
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
          AND (strpos(lower(s."title"), lower(${filters.query}::text)) > 0
            OR strpos(lower(COALESCE(a."importTitle", '')), lower(${filters.query}::text)) > 0)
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
            notes: true,
            segmentsJson: true,
            rideExecutionJson: true,
            session: { select: { title: true, sport: true, plannedBaselineJson: true, blocks: { orderBy: { sortOrder: 'asc' } } } },
          },
        });
        return {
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
            const rideStructure = summarizeRideStructure(readRideExecution(activity.rideExecutionJson, activity.durationSec), activity.sessionId);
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
              rideWork: rideStructure?.work ?? null,
              segments: rideStructure?.segments ?? parseActivitySegments(activity.segmentsJson),
            };
          }),
        };
      });
    },

    /** The given sessions that are the athlete's own scheduled or started sessions; others are omitted. */
    async listRideSessionStates(userId: number, sessionIds: number[]): Promise<Array<{ id: number; title: string; status: 'planned' | 'skipped' | 'completed' }>> {
      if (sessionIds.length === 0) return [];
      const sessions = await db.session.findMany({
        where: { id: { in: sessionIds }, athleteId: userId, OR: [{ date: { not: null } }, { source: STARTED_WORKOUT_SOURCE }] },
        select: { id: true, title: true, status: true, activity: { select: { id: true } } },
      });
      return sessions.map((session) => ({ id: session.id, title: session.title, status: rideSessionState(session) }));
    },

    async loadCalendarWorkoutPreview(userId: number, sessionId: number) {
      const session = await db.session.findUnique({
        where: { id: sessionId, athleteId: userId, date: { not: null } },
        include: {
          athlete: { select: { performanceProfileJson: true } },
          blocks: { orderBy: { sortOrder: 'asc' } },
          activity: {
            select: {
              durationSec: true,
              tss: true,
              distanceMeters: true,
              rpe: true,
              metricsSource: true,
              zoneDistributionJson: true,
              importedSessionStatus: true,
              compliancePct: true,
              rideExecutionJson: true,
            },
          },
        },
      });
      if (!session?.athlete || !session.date) return null;

      const profile = parsePerformanceProfileJson(session.athlete.performanceProfileJson);
      const ftpWatts = profile.cycling.ftpWatts;
      const blocks = describeWorkoutBlocks(session.blocks, session.sport, profile);
      const { plannedDurationSec, plannedTss, rideStructure } = mapSessionSummary({ ...session, date: session.date }, { ftpWatts });
      const activityOnly = session.activity !== null && isActivityOnlySession(session, session.activity.importedSessionStatus);
      return {
        summary: session.summary,
        structure: buildWorkoutProfile(blocks, { sport: session.sport, profile, ftpWatts }),
        ftpWatts,
        plan: activityOnly || (session.activity && !plannedDurationSec) ? null : { durationSec: plannedDurationSec, tss: plannedTss },
        result: session.activity ? {
          durationSec: session.activity.durationSec,
          tss: recordedTss(session.activity),
          distanceMeters: session.activity.distanceMeters,
          rpe: session.activity.rpe,
          rideStructure,
          compliancePct: session.activity.compliancePct,
        } : null,
      };
    },

    /** `includeUnsaved` also opens a started workout that has no result yet, shown as today's. */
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
          activity: true,
        },
      });

      if (!session || session.athleteId !== userId || !session.athlete) {
        return null;
      }

      const unsaved = isUnsavedStartedWorkout(session);
      const today = fromDayKey(currentDayKey(timeZone));
      const date = session.date ?? (unsaved && includeUnsaved ? today : null);
      if (!date) return null;

      const profile = parsePerformanceProfileJson(athlete.performanceProfileJson);
      const summary = mapSessionSummary({ ...session, date }, { ftpWatts: profile.cycling.ftpWatts, today });
      const editor = createSessionEditorDraftFromPersisted(session.activity ? 'actual' : 'planned', {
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
          source: session.source,
          /** Started without planning it, and nothing is saved yet. */
          unsaved,
          canDelete: !session.activity && session.status !== 'completed',
          canReschedule: !session.activity && session.status !== 'completed',
          statusAction: getSessionStatusAction(session, userId),
          /** The activity the athlete can delete from this page; `restoresPlan` when it was matched to a planned workout. */
          canCompare: session.activity
            ? canCompareActivity({ metricsSource: session.activity.metricsSource, plannedBaselineJson: session.plannedBaselineJson, plannedBlockCount: session.blocks.length })
            : session.plannedBaselineJson !== null || session.blocks.length > 0,
          deletableActivity: session.activity && (DELETABLE_METRICS_SOURCES as readonly string[]).includes(session.activity.metricsSource)
            ? { id: session.activity.id, restoresPlan: !isActivityOnlySession(session, session.activity.importedSessionStatus) }
            : null,
          importedActivityId: session.activity && ['file-import', 'strava-import'].includes(session.activity.metricsSource)
            ? session.activity.id
            : null,
          notes: session.activity?.notes ?? session.athleteNotes ?? '',
          activityId: session.activity?.id ?? null,
          activityUpdatedAt: session.activity?.updatedAt ?? null,
          activityStartedAt: session.activity?.startedAt ?? null,
          activityCompletedAt: session.activity?.completedAt ?? null,
          activityTimezoneOffsetMinutes: session.activity?.sourceTimezoneOffsetMinutes ?? null,
          editor,
          blocks: describeWorkoutBlocks(session.blocks, session.sport, profile),
        },
      };
    },
  };
}

export const athleteService = createAthleteService();
