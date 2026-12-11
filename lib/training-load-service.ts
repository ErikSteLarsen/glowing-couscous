import { isLegacyImportSource } from './activity-source.ts';
import { prisma } from './prisma.ts';
import { parsePerformanceProfileJson } from './performance-profile.ts';
import { SKIPPED_SESSION_STATUS } from './athlete-session-status-service.ts';
import { plannedMetrics } from './planned-metrics.ts';
import { dayKeyInZone } from './user-time.ts';
import {
  FITNESS_DAYS,
  addDayKeys,
  buildLoadSeries,
  classifyCompliance,
  classifyForm,
  rampRate,
  summarizeWeeks,
  toDayKeyAtOffset,
  toDayKey,
  weekStartOf,
  type ComplianceState,
  type DayKey,
  type FormZone,
  type LoadPoint,
  type WeekSession,
  type WeekSummary,
} from './training-load.ts';

type TrainingLoadDeps = { db?: typeof prisma };

/** Sources whose completedAt is a calendar day stored at UTC noon, not an instant. */
const MANUAL_DAY_SOURCES = new Set(['manual-unplanned', 'manual-paired']);

const loadActivity = { completedAt: true, durationSec: true, tss: true, compliancePct: true, metricsSource: true, sourceTimezoneOffsetMinutes: true } as const;

export type SessionLoad = {
  sharedRide?: boolean;
  sessionId: number;
  /** Planned calendar day. */
  day: DayKey;
  /** Day the work was actually done, when completed. */
  actualDay: DayKey | null;
  sport: string;
  title: string;
  status: 'planned' | 'completed' | 'adjusted' | 'missed' | 'skipped';
  plannedDurationSec: number;
  plannedTss: number;
  actualDurationSec: number | null;
  actualTss: number | null;
  compliance: ComplianceState;
};

export type TrainingLoadOverview = {
  today: DayKey;
  series: LoadPoint[];
  current: {
    fitness: number;
    fatigue: number;
    form: number;
    formZone: FormZone;
    rampRate: number | null;
    /** Fitness four weeks ago, to show direction without a chart. */
    fitness28DaysAgo: number | null;
  };
  weeks: WeekSummary[];
  sessions: SessionLoad[];
};

function sessionStatus(session: { status: string; adjusted: boolean; activity: unknown }): SessionLoad['status'] {
  if (session.activity) return 'completed';
  if (session.status === SKIPPED_SESSION_STATUS) return 'skipped';
  if (session.status === 'missed') return 'missed';
  return session.adjusted ? 'adjusted' : 'planned';
}

export function createTrainingLoadService({ db = prisma }: TrainingLoadDeps = {}) {
  return {
    /**
     * Reads the athlete's own sessions around today and derives load, form,
     * weekly volume, and per-session compliance at read time.
     */
    async loadOverview(
      athleteId: number,
      { now = new Date(), historyDays = 84, projectDays = 14, timeZone }: { now?: Date; historyDays?: number; projectDays?: number; timeZone?: string } = {},
    ): Promise<TrainingLoadOverview> {
      const today = toDayKey(now);
      const from = addDayKeys(today, -historyDays);
      const to = addDayKeys(today, projectDays);
      // Three fitness time constants of history lets the averages settle before the visible range.
      const warmupStart = addDayKeys(from, -FITNESS_DAYS * 3);

      const records = await db.session.findMany({
        where: {
          athleteId,
          date: { gte: new Date(`${warmupStart}T00:00:00`), lte: new Date(`${to}T23:59:59.999`) },
        },
        select: {
          id: true,
          date: true,
          sport: true,
          title: true,
          status: true,
          source: true,
          adjusted: true,
          plannedBaselineJson: true,
          blocks: {
            select: {
              kind: true, zone: true, durationSec: true, reps: true, skipped: true,
              targetType: true, targetMode: true, targetReference: true,
              targetLow: true, targetHigh: true, targetLowDecimal: true, targetHighDecimal: true,
            },
            orderBy: { sortOrder: 'asc' },
          },
          athlete: { select: { performanceProfileJson: true } },
          activity: { select: loadActivity },
          rideWorkoutLink: { select: { riddenSec: true, compliancePct: true, activity: { select: loadActivity } } },
        },
        orderBy: [{ date: 'asc' }, { id: 'asc' }],
      });

      const sessions: SessionLoad[] = records.flatMap((record) => {
        if (!record.date) return [];
        const link = record.rideWorkoutLink;
        const activity = record.activity ?? (link ? { ...link.activity, durationSec: link.riddenSec, compliancePct: link.compliancePct, tss: null } : null);
        const status = sessionStatus({ ...record, activity });
        const ftpWatts = parsePerformanceProfileJson(record.athlete?.performanceProfileJson).cycling.ftpWatts;
        const planned = plannedMetrics(record, { completed: status === 'completed', metricsSource: activity?.metricsSource }, ftpWatts);
        const day = toDayKey(record.date);

        return [
          {
            sessionId: record.id,
            sharedRide: Boolean(link),
            day,
            actualDay: activity
              ? isLegacyImportSource(activity.metricsSource) && activity.sourceTimezoneOffsetMinutes !== null
                ? toDayKeyAtOffset(activity.completedAt, activity.sourceTimezoneOffsetMinutes)
                : MANUAL_DAY_SOURCES.has(activity.metricsSource)
                  // Logged activities store the chosen calendar day at UTC noon.
                  ? activity.completedAt.toISOString().slice(0, 10)
                  : timeZone ? dayKeyInZone(activity.completedAt, timeZone) : toDayKey(activity.completedAt)
              : null,
            sport: record.sport,
            title: record.title,
            status,
            plannedDurationSec: planned.durationSec,
            plannedTss: planned.tss,
            actualDurationSec: activity?.durationSec ?? null,
            actualTss: activity?.tss ?? null,
            compliance: classifyCompliance({
              status,
              day,
              today,
              plannedDurationSec: planned.durationSec,
              plannedTss: planned.tss,
              actualDurationSec: activity?.durationSec,
              actualTss: activity?.tss,
              compliancePct: activity?.compliancePct,
              metricsSource: activity?.metricsSource,
            }),
          },
        ];
      });

      const series = buildLoadSeries({
        actual: sessions.flatMap((session) =>
          session.actualTss === null ? [] : [{ day: session.actualDay ?? session.day, tss: session.actualTss }],
        ),
        planned: sessions.flatMap((session) =>
          session.status === 'completed' || session.status === 'missed' || session.status === 'skipped'
            ? []
            : [{ day: session.day, tss: session.plannedTss }],
        ),
        from,
        to,
        today,
        warmupStart,
        unknownActualDays: sessions.flatMap((session) =>
          !session.sharedRide && session.actualDurationSec !== null && session.actualTss === null ? [session.actualDay ?? session.day] : [],
        ),
      });

      const todayIndex = series.findIndex((point) => point.day === today);
      const todayPoint = series[todayIndex] ?? series[series.length - 1];
      const monthAgo = todayIndex >= 28 ? series[todayIndex - 28] : null;

      const currentWeek = weekStartOf(today);
      const weekStarts = Array.from({ length: Math.ceil(historyDays / 7) + 2 }, (_, index) =>
        addDayKeys(currentWeek, (index - Math.ceil(historyDays / 7)) * 7),
      );
      const weekSessions: WeekSession[] = sessions.filter((session) => session.day >= weekStarts[0]);

      return {
        today,
        series,
        current: {
          fitness: todayPoint?.fitness ?? 0,
          fatigue: todayPoint?.fatigue ?? 0,
          form: todayPoint?.form ?? 0,
          formZone: classifyForm(todayPoint?.form ?? 0),
          rampRate: rampRate(series, today),
          fitness28DaysAgo: monthAgo?.fitness ?? null,
        },
        weeks: summarizeWeeks(weekSessions, weekStarts),
        sessions: sessions.filter((session) => session.day >= from),
      };
    },
  };
}

export const trainingLoadService = createTrainingLoadService();
