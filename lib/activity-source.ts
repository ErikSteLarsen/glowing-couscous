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

/** Older summary importers (TCX, FIT, GPX) that keep only totals, never samples or blocks. */
function isLegacyImportSource(metricsSource: string | null | undefined): boolean {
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
