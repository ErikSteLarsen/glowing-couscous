import { hasOnlyActivityTotals } from './activity-source.ts';
import { parsePerformanceProfileJson } from './performance-profile.ts';
import { prisma } from './prisma.ts';
import { createSessionEditorDraftFromPersisted, deriveSessionEditorMetrics, type PersistedSessionBlock } from './session-editor.ts';
import { recordedTss } from './session-load.ts';
import { projectSessionSnapshotJson } from './session-snapshot-service.ts';
import { freeRideSeconds, readRideExecution, rideWorkoutResults, summarizeRideStructure, type RideExecution } from './ride/ride-execution.ts';
import { workoutRecordedLoad } from './activity-review.ts';
import { parseActivityTelemetry } from './activity-metrics.ts';

const comparisonActivity = { id: true, sessionId: true, actualSnapshotJson: true, rideExecutionJson: true, compliancePct: true, metricsSource: true, zoneDistributionJson: true, durationSec: true, tss: true, distanceMeters: true } as const;

type ComparisonSession = {
  id: number;
  athleteId: number | null;
  title?: string;
  sport?: string;
  date?: Date | null;
  plannedBaselineJson: string | null;
  blocks?: PersistedSessionBlock[];
  activity: {
    id?: number;
    sessionId?: number;
    actualSnapshotJson: string | null;
    rideExecutionJson?: string | null;
    compliancePct?: number | null;
    metricsSource: string;
    durationSec?: number;
    tss?: number | null;
    zoneDistributionJson?: string | null;
    distanceMeters?: number | null;
  } | null;
  rideWorkoutLink?: { riddenSec: number; compliancePct: number; activity: NonNullable<ComparisonSession['activity']> } | null;
  athlete: { performanceProfileJson?: string | null } | null;
};

type LinkedComparisonSession = {
  id: number;
  title: string;
  sport: string;
  date: Date | null;
  plannedBaselineJson: string | null;
  blocks: PersistedSessionBlock[];
};

type RideComparisonActivity = {
  telemetryJson: string | null;
  session: LinkedComparisonSession;
  workoutLinks: Array<{ previousDate: Date | null; session: LinkedComparisonSession }>;
};

type ComparisonDatabase = {
  session: {
    findUnique(args: unknown): Promise<ComparisonSession | null>;
  };
  activity?: {
    findUnique(args: unknown): Promise<RideComparisonActivity | null>;
  };
};

const linkedComparisonSession = {
  select: { id: true, title: true, sport: true, date: true, plannedBaselineJson: true, blocks: { orderBy: { sortOrder: 'asc' } } },
} as const;

function plannedBaseline(session: LinkedComparisonSession | (ComparisonSession & { blocks?: PersistedSessionBlock[] })) {
  const stored = projectSessionSnapshotJson(session.plannedBaselineJson, null).baseline;
  if (stored) return stored;
  return session.blocks?.length
    ? createSessionEditorDraftFromPersisted('planned', { ...session, scheduledDate: session.date ?? null })
    : null;
}

/** A ride that holds more than this one workout: other counted workouts or free riding. */
function rideHasOtherParts(execution: RideExecution, sessionId: number) {
  return freeRideSeconds(execution) > 0 || execution.segments.some((segment) => segment.kind === 'workout' && segment.sessionId !== sessionId);
}

function dayKey(date: Date | null) {
  return date ? date.toISOString().slice(0, 10) : null;
}

/**
 * Whether "Compare plan and result" has something to show for a finished session: a stored plan baseline,
 * or the planned blocks a recorded activity was matched to.
 */
export function canCompareActivity({ metricsSource, plannedBaselineJson, plannedBlockCount }: { metricsSource: string; plannedBaselineJson: string | null; plannedBlockCount: number }) {
  return !hasOnlyActivityTotals(metricsSource) && (plannedBaselineJson !== null || plannedBlockCount > 0);
}

/** One counted workout of a ride, planned against what was ridden for it. */
export type RideComparisonWorkout = {
  sessionId: number;
  title: string;
  /** The day it was planned when it moved to the ride day. */
  plannedOn: string | null;
  planned: { durationSec: number; tss: number } | null;
  recorded: { durationSec: number; tss: number | null };
  compliancePct: number | null;
  baseline: ReturnType<typeof plannedBaseline>;
};

export type ComparisonTotals = {
  /** For a workout ridden as part of a larger ride: this workout's own plan. */
  planned: { durationSec: number; tss: number } | null;
  /** Every counted workout of a ride that holds more than one part, and the whole ride against their summed plans. */
  ride?: {
    workouts: RideComparisonWorkout[];
    freeRideSec: number;
    planned: { durationSec: number; tss: number };
    recorded: { durationSec: number; tss: number | null };
  };
  recorded: {
    durationSec: number;
    tss: number | null;
    distanceMeters: number | null;
    rideStructure?: NonNullable<ReturnType<typeof summarizeRideStructure>>;
    compliancePct?: number | null;
  } | null;
};

export type SessionComparisonResult =
  | {
      ok: true;
      sessionId: number;
      baseline: ReturnType<typeof projectSessionSnapshotJson>['baseline'];
      actual: ReturnType<typeof projectSessionSnapshotJson>['actual'];
      hasDifference: boolean;
      ftpWatts: number | null;
      totals: ComparisonTotals;
    }
  | { ok: false; status: 404; error: string };

export function createSessionComparisonService({
  db = prisma as unknown as ComparisonDatabase,
}: { db?: ComparisonDatabase } = {}) {
  return {
    async loadComparison(athleteId: number, sessionId: number): Promise<SessionComparisonResult> {
      const session = await db.session.findUnique({
        where: { id: sessionId },
        select: {
          id: true,
          athleteId: true,
          title: true,
          sport: true,
          date: true,
          plannedBaselineJson: true,
          blocks: { orderBy: { sortOrder: 'asc' } },
          activity: { select: comparisonActivity },
          rideWorkoutLink: { select: { riddenSec: true, compliancePct: true, activity: { select: comparisonActivity } } },
          athlete: { select: { performanceProfileJson: true } },
        },
      });
      if (!session || session.athleteId !== athleteId) return { ok: false, status: 404, error: 'Workout not found.' };
      const link = session.rideWorkoutLink;
      const activity = session.activity ?? link?.activity ?? null;
      if (activity && hasOnlyActivityTotals(activity.metricsSource)) return { ok: false, status: 404, error: 'There’s nothing to compare for an activity that only has totals.' };

      const ftpWatts = parsePerformanceProfileJson(session.athlete?.performanceProfileJson).cycling.ftpWatts;
      const snapshots = projectSessionSnapshotJson(session.plannedBaselineJson, activity?.actualSnapshotJson);
      // A recorded ride matched to a plan stores no baseline snapshot: its planned blocks stay on the session.
      const baseline = snapshots.baseline ?? plannedBaseline(session);
      const execution = readRideExecution(activity?.rideExecutionJson, activity?.durationSec);
      const rideStructure = summarizeRideStructure(execution);
      const plannedMetrics = baseline ? deriveSessionEditorMetrics(baseline, ftpWatts) : null;
      const metricsOf = (draft: ReturnType<typeof plannedBaseline>) => {
        if (!draft) return null;
        const { durationSec, tss } = deriveSessionEditorMetrics(draft, ftpWatts);
        return { durationSec, tss };
      };

      // In a ride with other parts, this workout is held against its own ridden time and load, not the whole ride's.
      let own: { durationSec: number; tss: number | null } | null = null;
      let ride: ComparisonTotals['ride'];
      if (activity?.id !== undefined && execution && rideHasOtherParts(execution, session.id) && db.activity) {
        const recording = await db.activity.findUnique({
          where: { id: activity.id },
          select: {
            telemetryJson: true,
            session: linkedComparisonSession,
            workoutLinks: { orderBy: { sessionId: 'asc' }, select: { previousDate: true, session: linkedComparisonSession } },
          },
        });
        const points = parseActivityTelemetry(recording?.telemetryJson)?.points ?? [];
        const durationSec = activity.durationSec ?? 0;
        const results = new Map(rideWorkoutResults(execution).map((result) => [result.sessionId, result]));
        const loadOf = (id: number) => workoutRecordedLoad(execution, id, points, durationSec, ftpWatts);
        const mine = loadOf(session.id);
        own = { durationSec: link?.riddenSec ?? mine.riddenSec, tss: mine.tss };
        if (recording && !link) {
          const counted = [
            { previousDate: null, session: recording.session },
            ...recording.workoutLinks,
          ].filter(({ session: workout }) => results.has(workout.id));
          const workouts = counted.map(({ previousDate, session: workout }): RideComparisonWorkout => {
            const load = loadOf(workout.id);
            const plannedOn = dayKey(previousDate);
            return {
              sessionId: workout.id,
              title: workout.title,
              plannedOn: plannedOn !== null && plannedOn !== dayKey(workout.date) ? plannedOn : null,
              planned: metricsOf(plannedBaseline(workout)),
              recorded: { durationSec: load.riddenSec, tss: load.tss },
              compliancePct: results.get(workout.id)?.completionPct ?? null,
              baseline: plannedBaseline(workout),
            };
          });
          ride = {
            workouts,
            freeRideSec: freeRideSeconds(execution),
            planned: workouts.reduce((sum, { planned }) => ({ durationSec: sum.durationSec + (planned?.durationSec ?? 0), tss: sum.tss + (planned?.tss ?? 0) }), { durationSec: 0, tss: 0 }),
            recorded: { durationSec, tss: recordedTss({ ...activity, tss: activity.tss ?? null }) },
          };
        }
      }
      return {
        ok: true,
        sessionId: session.id,
        baseline,
        actual: snapshots.actual,
        hasDifference: snapshots.actual !== null,
        ftpWatts,
        totals: {
          planned: plannedMetrics ? { durationSec: plannedMetrics.durationSec, tss: plannedMetrics.tss } : null,
          ...(ride ? { ride } : {}),
          recorded: activity && typeof activity.durationSec === 'number'
            ? {
              durationSec: own?.durationSec ?? link?.riddenSec ?? activity.durationSec,
              tss: own ? own.tss : link ? null : recordedTss({ ...activity, tss: activity.tss ?? null }),
              distanceMeters: own || link ? null : activity.distanceMeters ?? null,
              ...(rideStructure ? { rideStructure, compliancePct: link?.compliancePct ?? activity.compliancePct } : {}),
            }
            : null,
        },
      };
    },
  };
}

export const sessionComparisonService = createSessionComparisonService();
