import { homeActivityLoadAvailable } from './home-summary.ts';

/**
 * The training load an activity recorded, or null when it has none: a workout
 * that was done never borrows its planned TSS. Calendar, Home, My activities and
 * the workout page all read load through this rule.
 */
export function recordedTss(activity: { tss: number | null; metricsSource?: string | null; zoneDistributionJson?: string | null }): number | null {
  return homeActivityLoadAvailable({ tss: activity.tss, metricsSource: activity.metricsSource ?? '', zoneDistributionJson: activity.zoneDistributionJson }) ? activity.tss : null;
}

/** "42 TSS", "42 TSS planned", or "No TSS" when an activity has no recorded load. */
export function formatTss(tss: number | null, { planned = false }: { planned?: boolean } = {}): string {
  if (tss === null) return 'No TSS';
  return `${tss} TSS${planned ? ' planned' : ''}`;
}
