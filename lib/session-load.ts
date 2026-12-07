type RecordedLoadActivity = { tss: number | null; metricsSource?: string | null; zoneDistributionJson?: string | null; rideExecutionJson?: string | null };

/**
 * Whether an activity's stored tss is a defensible load. Legacy imports used 0 for missing load;
 * new recorded rides use null for missing power load. A legacy 0 counts only when measured zones back it.
 */
export function hasRecordedLoad(activity: RecordedLoadActivity): boolean {
  if (activity.tss === null) return false;
  if (activity.rideExecutionJson || !['file-import', 'strava-import'].includes(activity.metricsSource ?? '') || activity.tss !== 0) return true;
  try {
    const zones: unknown = JSON.parse(activity.zoneDistributionJson ?? 'null');
    return Array.isArray(zones) && zones.length === 5 && zones.every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)
      && zones.some((value) => value > 0);
  } catch {
    return false;
  }
}

/**
 * The training load an activity recorded, or null when it has none: a workout
 * that was done never borrows its planned TSS. Calendar, Home, My activities and
 * the workout page all read load through this rule.
 */
export function recordedTss(activity: RecordedLoadActivity): number | null {
  return hasRecordedLoad(activity) ? activity.tss : null;
}

/** "42 TSS", "42 TSS planned", or "No TSS" when an activity has no recorded load. */
export function formatTss(tss: number | null, { planned = false }: { planned?: boolean } = {}): string {
  if (tss === null) return 'No TSS';
  return `${tss} TSS${planned ? ' planned' : ''}`;
}
