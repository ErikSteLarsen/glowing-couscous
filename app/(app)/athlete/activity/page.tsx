import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { format } from 'date-fns';

import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { ActionLink, EmptyState, PageShell, secondaryButtonClassName, TopBar } from '@/components/ui';
import { WorkoutCard, WorkoutCardFooter, WorkoutCardGrid, WorkoutCardHeader, WorkoutCardMeta, WorkoutCardProfile, WorkoutCardSummary } from '@/components/library/WorkoutCard';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { MetricPair } from '@/components/tempobuilder/MetricPair';
import { SessionBlockBar } from '@/components/tempobuilder/SessionBlockBar';
import { SessionComparisonDialog } from '@/components/SessionComparisonDialog';
import { StravaUploadStatus } from '@/components/StravaUploadStatus';
import { stravaActivityUrl } from '@/lib/strava-post';
import { getCurrentUser } from '@/lib/auth-session';
import { athleteService } from '@/lib/athlete-service';
import { formatDuration } from '@/lib/format-duration';
import { formatTss } from '@/lib/session-load';
import { formatDistance } from '@/lib/format-distance';
import { ACTIVITY_PAGE_SIZE, getActivityHref, parseActivityFilters } from '@/lib/activity-navigation';
import { ActivityFilterBar } from './ActivityFilterBar';

export const metadata: Metadata = { title: 'My activities' };

export default async function AthleteActivityPage({ searchParams }: {
  searchParams: Promise<{ q?: string | string[]; page?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const filters = parseActivityFilters(await searchParams);
  const activityFeed = await athleteService.loadActivityFeed(user.id, filters);
  if (!activityFeed) redirect('/login');
  const { missingTraceIds } = activityFeed;
  if (missingTraceIds.length) after(() => athleteService.fillActivityTraces(user.id, missingTraceIds));
  const isFiltered = Boolean(filters.query);
  const firstResult = (activityFeed.page - 1) * ACTIVITY_PAGE_SIZE + 1;
  const lastResult = firstResult + activityFeed.activities.length - 1;
  const months = groupByMonth(activityFeed.activities);
  return (
    <PageShell size="wide">
      <TopBar title="My activities" description="Your rides recorded in TempoBuilder." />
      <UnsavedRidesNotice userId={user.id} />
      <ActivityFilterBar filters={filters} />

      <dl aria-label="Totals" className="flex flex-wrap gap-x-6 gap-y-2 border-y border-[var(--border)] py-3 text-sm">
        <MetricPair inline label="Activities" value={activityFeed.count} />
        <MetricPair inline label="Time" value={formatDuration(activityFeed.totals.durationSec)} />
        <MetricPair
          inline
          label="Load"
          value={activityFeed.totals.unknownLoad
            ? `No TSS for ${activityFeed.totals.unknownLoad} ${activityFeed.totals.unknownLoad === 1 ? 'activity' : 'activities'}`
            : `${activityFeed.totals.tss} TSS`}
        />
      </dl>

      {activityFeed.activities.length === 0 ? (
        <ActivityEmptyState isFiltered={isFiltered} />
      ) : (
        <>
          {activityFeed.totalPages > 1 ? <p className="data text-sm text-[var(--text-secondary)]">Showing {firstResult}–{lastResult} of {activityFeed.count}</p> : null}
          {months.map((month) => (
            <section key={month.key} aria-labelledby={`month-${month.key}`} className="@container flex flex-col gap-3">
              <h2 id={`month-${month.key}`} className="flex items-baseline gap-2 text-sm font-medium text-[var(--text)]">
                {month.label}<span className="data text-[13px] font-normal text-[var(--text-muted)]">{month.activities.length}</span>
              </h2>
              <WorkoutCardGrid label={`Activities in ${month.label}`}>
                {month.activities.map((activity) => {
                  const planLine = activity.ridePlanLine ?? (activity.plannedDurationSec > 0
                    ? `Done ${formatDuration(activity.durationSec)} of ${formatDuration(activity.plannedDurationSec)} planned`
                    : null);
                  const power = activity.trace?.averagePowerWatts;
                  const heartRate = activity.trace?.averageHeartRateBpm;
                  return (
                    <li key={activity.id} className="min-w-0">
                      <WorkoutCard>
                        <WorkoutCardHeader href={`/athlete/session/${activity.sessionId}?from=activity`} aside={formatDuration(activity.durationSec)}>
                          {activity.title}
                        </WorkoutCardHeader>
                        <WorkoutCardMeta>
                          <span>{format(activity.completedAt, 'EEE d MMM')}</span>
                        </WorkoutCardMeta>
                        <div className="mt-2">
                          <StravaUploadStatus url={activity.stravaPostActivityId ? stravaActivityUrl(activity.stravaPostActivityId) : null} compact />
                        </div>
                        <WorkoutCardProfile position="inline">
                          {activity.trace
                            ? <ActivityCardTrace trace={activity.trace} bands={activity.rideBands} ftpWatts={activityFeed.ftpWatts} label={activity.title} recordedZone={activity.recordedZone} />
                            : activity.segments.length
                              ? <SessionBlockBar segments={activity.segments} size="card" />
                              : <div aria-hidden="true" className="h-[32px] border-b border-dashed border-[var(--border)]" />}
                        </WorkoutCardProfile>
                        {planLine ? <p className="data mt-2 text-[12px] text-[var(--text-secondary)]">{planLine}</p> : null}
                        {activity.notes ? <WorkoutCardSummary lines={1}>{activity.notes}</WorkoutCardSummary> : null}
                        <WorkoutCardFooter
                          metrics={[
                            { label: 'Training load', value: formatTss(activity.tss), hideLabel: true },
                            ...(activity.distanceMeters === null ? [] : [{ label: 'Distance', value: formatDistance(activity.distanceMeters), hideLabel: true }]),
                            ...(power == null
                              ? heartRate == null ? [] : [{ label: 'Average heart rate', value: `${heartRate}\u00A0bpm`, hideLabel: true }]
                              : [{ label: 'Average power', value: `${power}\u00A0W`, hideLabel: true }]),
                          ]}
                          actions={activity.canCompare ? <SessionComparisonDialog sessionId={activity.sessionId} label="Compare" /> : null}
                        />
                      </WorkoutCard>
                    </li>
                  );
                })}
              </WorkoutCardGrid>
            </section>
          ))}
          {activityFeed.totalPages > 1 ? (
            <nav aria-label="Activity pages" className="flex flex-wrap items-center justify-between gap-3 max-md:[&>a]:min-h-11">
              {activityFeed.page > 1 ? <ActionLink href={getActivityHref(filters, activityFeed.page - 1)} tone="secondary">Newer</ActionLink> : <span />}
              <span className="data text-sm text-[var(--text-secondary)]">Page {activityFeed.page} of {activityFeed.totalPages}</span>
              {activityFeed.page < activityFeed.totalPages ? <ActionLink href={getActivityHref(filters, activityFeed.page + 1)} tone="secondary">Older</ActionLink> : <span />}
            </nav>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

function ActivityEmptyState({ isFiltered }: { isFiltered: boolean }) {
  if (isFiltered) {
    return (
      <EmptyState
        title="No activities match"
        description="Try a different workout or ride name."
        action={<Link href="/athlete/activity" className={`${secondaryButtonClassName} max-md:min-h-11`}>Clear search</Link>}
      />
    );
  }
  return (
    <EmptyState
      title="No rides yet"
      description="Your rides appear here after you finish and save them."
      action={<Link href="/athlete/workouts" className={`${secondaryButtonClassName} max-md:min-h-11`}>Browse workouts</Link>}
    />
  );
}

function groupByMonth<T extends { completedAt: Date }>(activities: T[]) {
  const months: Array<{ key: string; label: string; activities: T[] }> = [];
  for (const activity of activities) {
    const key = format(activity.completedAt, 'yyyy-MM');
    const last = months.at(-1);
    if (last?.key === key) last.activities.push(activity);
    else months.push({ key, label: format(activity.completedAt, 'MMMM yyyy'), activities: [activity] });
  }
  return months;
}
