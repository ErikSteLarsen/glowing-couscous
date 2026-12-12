import { Prisma } from '@prisma/client';
import { STARTED_WORKOUT_SOURCE } from './started-workout.ts';

const TOTALS_ONLY_METRICS_SOURCES = ['tcx-import', 'fit-import', 'gpx-import'] as const;

/**
 * True when the session exists only to hold its activity (an unmatched import, a hand log saved
 * on its own, a started workout), so deleting the activity removes the session too.
 * Otherwise the activity was matched to a planned workout, which goes back to its earlier status.
 */
export function isActivityOnlySession(session: { source: string }, importedSessionStatus: string | null | undefined) {
  return (importedSessionStatus == null
      && (session.source === 'activity-import' || TOTALS_ONLY_METRICS_SOURCES.some((source) => session.source === `athlete-${source}`)))
    || session.source === 'athlete-manual'
    || session.source === STARTED_WORKOUT_SOURCE;
}

const FILE_LABELS: Record<string, string> = {
  'fit-import': 'FIT file',
  'gpx-import': 'GPX file',
  'tcx-import': 'TCX file',
  'file-import': 'Activity file',
};

export type ActivitySource = {
  group: 'recorded' | 'imported' | 'manual';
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

/** Summary activities give totals without stored samples. */
export function hasOnlyActivityTotals(metricsSource: string | null | undefined): boolean {
  return metricsSource === 'manual-unplanned' || metricsSource === 'manual-paired' || isLegacyImportSource(metricsSource);
}

/**
 * The one rule for "an activity this app recorded": a Ride recording or a guided-player
 * completion (`recordedWith`). Rows saved before that column existed count only when they carry
 * a ride execution and no external source, because only the Ride recorder ever stored one.
 * Older imports, hand logs and Strava downloads stay stored but are hidden everywhere.
 */
export const APP_RECORDED_ACTIVITY_WHERE = {
  OR: [
    { recordedWith: { in: ['ride', 'live'] } },
    { recordedWith: null, externalSource: null, rideExecutionJson: { not: null } },
  ],
} satisfies Prisma.ActivityWhereInput;

/** `APP_RECORDED_ACTIVITY_WHERE` for raw SQL over an `Activity` alias. */
export function appRecordedActivitySql(alias: string) {
  const a = Prisma.raw(`"${alias.replace(/"/g, '')}"`);
  return Prisma.sql`(${a}."recordedWith" IN ('ride', 'live')
    OR (${a}."recordedWith" IS NULL AND ${a}."externalSource" IS NULL AND ${a}."rideExecutionJson" IS NOT NULL))`;
}

export function isAppRecordedActivity(activity: { recordedWith: string | null; externalSource: string | null; rideExecutionJson: string | null }) {
  return activity.recordedWith === 'ride' || activity.recordedWith === 'live'
    || (activity.recordedWith === null && activity.externalSource === null && activity.rideExecutionJson !== null);
}
