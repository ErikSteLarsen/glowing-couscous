// Kept apart from session-load.ts so client components that format load do not
// bundle the planner and snapshot code this rule needs.
import { plannedBlocksSurviveCompletion } from './activity-source.ts';
import { derivePlannerSessionMetrics, type PlannerSessionMetricBlock } from './planner-source-metrics.ts';
import { deriveSessionEditorMetrics } from './session-editor.ts';
import { deserializeSessionSnapshot } from './session-snapshot-service.ts';
import { isStartedWorkout } from './started-workout.ts';

const NO_PLAN = { durationSec: 0, tss: 0 };

/**
 * What was planned. Completing a session with actuals replaces its blocks
 * with the work done, so the plan is the saved baseline; earlier completions
 * kept the planned blocks. Without either, there is no plan to compare with.
 */
export function plannedMetrics(
  session: { sport: string; source?: string | null; plannedBaselineJson?: string | null; blocks: PlannerSessionMetricBlock[] },
  completion: { completed: boolean; metricsSource?: string | null },
  ftpWatts?: number | null,
) {
  if (isStartedWorkout(session)) return NO_PLAN;
  if (!completion.completed) return derivePlannerSessionMetrics(session.blocks, session.sport, { ftpWatts });
  const baseline = deserializeSessionSnapshot('planned', session.plannedBaselineJson);
  if (baseline) return deriveSessionEditorMetrics(baseline, ftpWatts);
  return plannedBlocksSurviveCompletion(completion.metricsSource)
    ? derivePlannerSessionMetrics(session.blocks, session.sport, { ftpWatts })
    : NO_PLAN;
}
