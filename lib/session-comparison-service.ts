import { parsePerformanceProfileJson } from './performance-profile.ts';
import { prisma } from './prisma.ts';
import { createSessionEditorDraftFromPersisted, deriveSessionEditorMetrics, type PersistedSessionBlock } from './session-editor.ts';
import { recordedTss } from './session-load.ts';
import { projectSessionSnapshotJson } from './session-snapshot-service.ts';
import { readRideExecution, summarizeRideStructure } from './ride/ride-execution.ts';

type ComparisonSession = {
  id: number;
  athleteId: number | null;
  title?: string;
  sport?: string;
  date?: Date | null;
  plannedBaselineJson: string | null;
  blocks?: PersistedSessionBlock[];
  activity: {
    actualSnapshotJson: string | null;
    rideExecutionJson?: string | null;
    compliancePct?: number | null;
    recordedWith?: string | null;
    metricsSource: string;
    durationSec?: number;
    tss?: number | null;
    zoneDistributionJson?: string | null;
    distanceMeters?: number | null;
  } | null;
  athlete: { performanceProfileJson?: string | null } | null;
};

type ComparisonDatabase = {
  session: {
    findUnique(args: unknown): Promise<ComparisonSession | null>;
  };
};

/** Activities that keep only totals, logged by hand or from the older summary importers; they have no comparison. */
const TOTALS_ONLY_SOURCES = ['manual-paired', 'manual-unplanned', 'tcx-import', 'fit-import', 'gpx-import'];

/**
 * Whether "Compare plan and result" has something to show for a finished session: a stored plan baseline,
 * or the planned blocks a recorded activity was matched to.
 */
export function canCompareActivity({ metricsSource, plannedBaselineJson, plannedBlockCount }: { metricsSource: string; plannedBaselineJson: string | null; plannedBlockCount: number }) {
  return !TOTALS_ONLY_SOURCES.includes(metricsSource) && (plannedBaselineJson !== null || plannedBlockCount > 0);
}

export type ComparisonTotals = {
  planned: { durationSec: number; tss: number } | null;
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
          activity: { select: { actualSnapshotJson: true, rideExecutionJson: true, compliancePct: true, recordedWith: true, metricsSource: true, zoneDistributionJson: true, durationSec: true, tss: true, distanceMeters: true } },
          athlete: { select: { performanceProfileJson: true } },
        },
      });
      if (!session || session.athleteId !== athleteId) return { ok: false, status: 404, error: 'Workout not found.' };
      if (session.activity && TOTALS_ONLY_SOURCES.includes(session.activity.metricsSource)) return { ok: false, status: 404, error: 'There’s nothing to compare for an activity that only has totals.' };

      const ftpWatts = parsePerformanceProfileJson(session.athlete?.performanceProfileJson).cycling.ftpWatts;
      const snapshots = projectSessionSnapshotJson(session.plannedBaselineJson, session.activity?.actualSnapshotJson);
      // A recorded ride matched to a plan stores no baseline snapshot: its planned blocks stay on the session.
      const baseline = snapshots.baseline ?? (session.blocks?.length
        ? createSessionEditorDraftFromPersisted('planned', { ...session, scheduledDate: session.date ?? null })
        : null);
      const activity = session.activity;
      const rideStructure = summarizeRideStructure(readRideExecution(activity?.rideExecutionJson, activity?.durationSec), sessionId);
      const plannedMetrics = baseline ? deriveSessionEditorMetrics(baseline, ftpWatts) : null;
      return {
        ok: true,
        sessionId: session.id,
        baseline,
        actual: snapshots.actual,
        hasDifference: snapshots.actual !== null,
        ftpWatts,
        totals: {
          planned: plannedMetrics ? { durationSec: plannedMetrics.durationSec, tss: plannedMetrics.tss } : null,
          recorded: activity && typeof activity.durationSec === 'number'
            ? {
              durationSec: activity.durationSec,
              tss: recordedTss({ ...activity, tss: activity.tss ?? null }),
              distanceMeters: activity.distanceMeters ?? null,
              ...(rideStructure ? { rideStructure, compliancePct: activity.compliancePct } : {}),
            }
            : null,
        },
      };
    },
  };
}

export const sessionComparisonService = createSessionComparisonService();
