import { STARTED_WORKOUT_SOURCE } from './started-workout.ts';

/**
 * Where an activity came from, for My activities: recorded in TempoBuilder
 * (Ride or the guided player), imported (a file or Strava), or entered by hand
 * (logged, or a planned workout marked done).
 */
export const ACTIVITY_SOURCE_GROUPS = [
  { id: 'recorded', label: 'Recorded here' },
  { id: 'imported', label: 'Imported' },
  { id: 'manual', label: 'Logged by hand' },
] as const;

export type ActivitySourceGroup = (typeof ACTIVITY_SOURCE_GROUPS)[number]['id'];

export const TOTALS_ONLY_METRICS_SOURCES = ['tcx-import', 'fit-import', 'gpx-import'] as const;

export const IMPORTED_METRICS_SOURCES = ['file-import', 'strava-import', ...TOTALS_ONLY_METRICS_SOURCES] as const;

/** Activities the athlete can delete: imports, rides recorded with Ride (saved as file imports) and hand-logged activities. */
export const DELETABLE_METRICS_SOURCES = [...IMPORTED_METRICS_SOURCES, 'manual-unplanned', 'manual-paired'] as const;

/**
 * True when the session exists only to hold its activity (an unmatched import, a hand log saved
 * on its own, a started workout), so deleting the activity removes it from the Calendar too.
 * Otherwise the activity was matched to a planned workout, which goes back to its earlier status.
 */
export function isActivityOnlySession(session: { source: string }, importedSessionStatus: string | null | undefined) {
  return (importedSessionStatus == null
      && (session.source === 'activity-import' || TOTALS_ONLY_METRICS_SOURCES.some((source) => session.source === `athlete-${source}`)))
    || session.source === 'athlete-manual'
    || session.source === STARTED_WORKOUT_SOURCE;
}

export function parseActivitySourceGroup(value: unknown): ActivitySourceGroup | null {
  return ACTIVITY_SOURCE_GROUPS.find((group) => group.id === value)?.id ?? null;
}

const FILE_LABELS: Record<string, string> = {
  'fit-import': 'FIT file',
  'gpx-import': 'GPX file',
  'tcx-import': 'TCX file',
  'file-import': 'Activity file',
};

export type ActivitySource = {
  group: ActivitySourceGroup;
  /** The exact way in, for its icon. */
  kind: 'ride' | 'live' | 'strava' | 'file' | 'logged' | 'done';
  label: string;
};

export function describeActivitySource(activity: { metricsSource: string; recordedWith: string | null; externalSource: string | null }): ActivitySource {
  if (activity.recordedWith === 'ride') return { group: 'recorded', kind: 'ride', label: 'Recorded with Ride' };
  if (activity.recordedWith === 'live') return { group: 'recorded', kind: 'live', label: 'Followed in TempoBuilder' };
  if (activity.metricsSource === 'strava-import' || activity.externalSource === 'STRAVA') return { group: 'imported', kind: 'strava', label: 'From Strava' };
  if (Object.hasOwn(FILE_LABELS, activity.metricsSource)) return { group: 'imported', kind: 'file', label: FILE_LABELS[activity.metricsSource] };
  if (activity.metricsSource === 'manual-unplanned' || activity.metricsSource === 'manual-paired') return { group: 'manual', kind: 'logged', label: 'Logged by hand' };
  return { group: 'manual', kind: 'done', label: 'Marked done' };
}

/** Older summary importers (TCX, FIT, GPX) that keep only totals, never samples or blocks. */
export function isLegacyImportSource(metricsSource: string | null | undefined): boolean {
  return TOTALS_ONLY_METRICS_SOURCES.some((source) => source === metricsSource);
}

/** Compare: activities with only totals (logged by hand or a legacy import) have no plan-and-result comparison. */
export function hasOnlyActivityTotals(metricsSource: string | null | undefined): boolean {
  return metricsSource === 'manual-unplanned' || metricsSource === 'manual-paired' || isLegacyImportSource(metricsSource);
}

/**
 * Planned baseline: without a stored baseline, a completion falls back to the session's blocks
 * only when they still hold the plan. Totals-only activities and actual blocks recorded over the
 * plan (`manual-actual`) do not.
 */
export function plannedBlocksSurviveCompletion(metricsSource: string | null | undefined): boolean {
  return metricsSource !== 'manual-actual' && !hasOnlyActivityTotals(metricsSource);
}

/**
 * Calendar compliance: a legacy import or a hand log paired with a planned workout is compared by
 * time logged only. An unplanned hand log is classified from its numbers like any other activity.
 */
export function isDurationOnlyCompliance(metricsSource: string | null | undefined): boolean {
  return metricsSource === 'manual-paired' || isLegacyImportSource(metricsSource);
}
