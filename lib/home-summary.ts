import { format } from 'date-fns';

import { hasRecordedLoad } from './session-load.ts';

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

export function summarizeHomeActivities(activities: HomeActivity[]): HomeTotals {
  const uniqueActivities = [...new Map(activities.map((activity) => [activity.id, activity])).values()];
  const available = uniqueActivities.filter(hasRecordedLoad);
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
    loadAvailable: hasRecordedLoad(activity),
    sourceLabel: activity.metricsSource === 'strava-import' ? 'Strava' : activity.metricsSource === 'file-import' ? 'Activity file' : 'Logged by hand',
  };
}
