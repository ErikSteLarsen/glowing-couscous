import { format } from 'date-fns';

export type HomeActivity = {
  id: number;
  sessionId: number;
  completedAt: Date;
  durationSec: number;
  /** Null when no defensible TSS was recorded; never a measured zero. */
  tss: number | null;
  metricsSource: string;
  zoneDistributionJson?: string | null;
  rideExecutionJson?: string | null;
  importTitle?: string | null;
  session: { title: string };
};

export type HomeTotals = {
  count: number;
  durationSec: number;
  tss: number | null;
  loadUnavailableCount: number;
};

// Legacy imports used 0 for missing load. New recorded rides use null for missing power load.
export function homeActivityLoadAvailable(activity: Pick<HomeActivity, 'tss' | 'metricsSource' | 'zoneDistributionJson' | 'rideExecutionJson'>) {
  if (activity.tss === null) return false;
  if (activity.rideExecutionJson || !['file-import', 'strava-import'].includes(activity.metricsSource) || activity.tss !== 0) return true;
  try {
    const zones: unknown = JSON.parse(activity.zoneDistributionJson ?? 'null');
    return Array.isArray(zones) && zones.length === 5 && zones.every((value) => typeof value === 'number' && Number.isFinite(value) && value >= 0)
      && zones.some((value) => value > 0);
  } catch {
    return false;
  }
}

export function summarizeHomeActivities(activities: HomeActivity[]): HomeTotals {
  const uniqueActivities = [...new Map(activities.map((activity) => [activity.id, activity])).values()];
  const available = uniqueActivities.filter(homeActivityLoadAvailable);
  return {
    count: uniqueActivities.length,
    durationSec: uniqueActivities.reduce((sum, activity) => sum + activity.durationSec, 0),
    tss: uniqueActivities.length > 0 && available.length === 0 ? null : available.reduce((sum, activity) => sum + (activity.tss ?? 0), 0),
    loadUnavailableCount: uniqueActivities.length - available.length,
  };
}

export function homeActivityReadout(activity: HomeActivity) {
  return {
    id: activity.id,
    sessionId: activity.sessionId,
    title: activity.importTitle || activity.session.title,
    completedAt: activity.completedAt,
    label: format(activity.completedAt, 'd\u00A0MMM'),
    dateLabel: format(activity.completedAt, 'd\u00A0MMM\u00A0yyyy'),
    durationSec: activity.durationSec,
    tss: activity.tss,
    loadAvailable: homeActivityLoadAvailable(activity),
    sourceLabel: activity.metricsSource === 'strava-import' ? 'Strava' : activity.metricsSource === 'file-import' ? 'Activity file' : 'Logged by hand',
  };
}
