import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { format } from 'date-fns';
import { Check, CloudOff } from 'lucide-react';
import { fromDayKey } from '@/lib/day-key';
import { getRequestTimeZone } from '@/lib/request-time-zone';

import { LinkProgress } from '@/components/LinkProgress';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { ActionLink, EmptyState, PageShell, secondaryButtonClassName, TopBar } from '@/components/ui';
import { WorkoutCard, WorkoutCardFooter, WorkoutCardGrid, WorkoutCardHeader, WorkoutCardMeta, WorkoutCardProfile, WorkoutCardSummary } from '@/components/library/WorkoutCard';
import { PowerValue } from '@/components/PowerValue';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { MetricPair } from '@/components/tempo/MetricPair';
import { SessionBlockBar } from '@/components/tempo/SessionBlockBar';
import { StravaUploadStatus } from '@/components/StravaUploadStatus';
import { stravaActivityUrl } from '@/lib/strava-post';
import { getCurrentUser } from '@/lib/auth-session';
import { athleteService } from '@/lib/athlete-service';
import { accountService } from '@/lib/account-service';
import { formatClock, formatDuration } from '@/lib/format-duration';
import { formatTss } from '@/lib/session-load';
import { formatDistance } from '@/lib/format-distance';
import { ACTIVITY_PAGE_SIZE, activityViewCookie, getActivityHref, parseActivityFilters } from '@/lib/activity-navigation';
import { ActivityFilterBar } from './ActivityFilterBar';
import styles from './activity.module.css';

export const metadata: Metadata = { title: 'My activities' };

export default async function AthleteActivityPage({ searchParams }: {
  searchParams: Promise<{ sort?: string | string[]; q?: string | string[]; page?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const filters = parseActivityFilters(await searchParams);
  const [activityFeed, account] = await Promise.all([
    athleteService.loadActivityFeed(user.id, filters, await getRequestTimeZone()),
    accountService.getControls(user.id),
  ]);
  if (!activityFeed) redirect('/login');
  const { missingTraceIds } = activityFeed;
  if (missingTraceIds.length) after(() => athleteService.fillActivityTraces(user.id, missingTraceIds));
  const isFiltered = Boolean(filters.query);
  const firstResult = (activityFeed.page - 1) * ACTIVITY_PAGE_SIZE + 1;
  const lastResult = firstResult + activityFeed.activities.length - 1;
  const list = (await cookies()).get(activityViewCookie)?.value === 'list';
  const grouped = filters.sort === 'newest' || filters.sort === 'oldest';
  const groups = grouped ? groupByMonth(activityFeed.activities) : [{ key: 'all', label: '', activities: activityFeed.activities }];
  const Grid = list ? ActivityList : WorkoutCardGrid;
  const stravaConnected = account?.strava.connected;
  return (
    <PageShell size="wide">
      <TopBar title="My activities" description="Your rides recorded in Tempo." />
      <UnsavedRidesNotice userId={user.id} />
      <ActivityFilterBar filters={filters} view={list ? 'list' : 'cards'} />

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
        <ActivityEmptyState clearHref={isFiltered ? getActivityHref({ ...filters, query: '' }, 1) : null} />
      ) : (
        <>
          {activityFeed.totalPages > 1 ? <p className="data text-sm text-[var(--text-secondary)]">Showing {firstResult}–{lastResult} of {activityFeed.count}</p> : null}
          {groups.map((month) => (
            <section key={month.key} aria-labelledby={grouped ? `month-${month.key}` : undefined} className="@container flex flex-col gap-3">
              {grouped && <h2 id={`month-${month.key}`} className="flex items-baseline gap-2 text-sm font-medium text-[var(--text)]">
                {month.label}<span className="data text-[13px] font-normal text-[var(--text-muted)]">{month.activities.length}</span>
              </h2>}
              <Grid label={grouped ? `Activities in ${month.label}` : 'Activities'}>
                {month.activities.map((activity) => {
                  const power = activity.trace?.averagePowerWatts;
                  const heartRate = activity.trace?.averageHeartRateBpm;
                  const profile = activity.trace
                    ? <ActivityCardTrace trace={activity.trace} bands={activity.rideBands} ftpWatts={activityFeed.ftpWatts} label={activity.title} recordedZone={activity.recordedZone} />
                    : activity.segments.length
                      ? <SessionBlockBar segments={activity.segments} size="card" />
                      : <div aria-hidden="true" className="h-[32px] border-b border-dashed border-[var(--border)]" />;
                  const url = activity.stravaPostActivityId ? stravaActivityUrl(activity.stravaPostActivityId) : null;
                  const href = `/athlete/session/${activity.sessionId}?from=activity`;
                  const date = <time dateTime={activity.day}>{format(fromDayKey(activity.day), grouped ? 'EEE d MMM' : 'd MMM yyyy')}</time>;
                  if (list) return (
                    <li key={activity.id} className={styles.row}>
                      <Link href={href} className={styles.title}><span className="block truncate">{activity.title}</span><LinkProgress /></Link>
                      {date}
                      <div className={styles.trace}>{profile}</div>
                      <div className={styles.metrics}>
                        <span><span className="sr-only">Duration </span>{formatClock(activity.durationSec)}</span>
                        <span>{formatTss(activity.tss)}</span>
                        <span><span className="sr-only">Distance </span>{activity.distanceMeters === null ? '—' : formatDistance(activity.distanceMeters)}</span>
                        <span><span className="sr-only">{power != null ? 'Average power ' : 'Average heart rate '}</span>{power != null ? `${power} W` : heartRate != null ? `${heartRate} bpm` : '—'}</span>
                      </div>
                      <div className={styles.status}>{url || stravaConnected ? <StravaUploadStatus url={url} compact /> : null}</div>
                      {url
                        ? <a href={url} target="_blank" rel="noreferrer" className={styles.icon} aria-label="Posted to Strava"><Check size={16} /></a>
                        : stravaConnected ? <span className={styles.icon} title="Not uploaded to Strava"><CloudOff size={15} /><span className="sr-only">Not uploaded to Strava</span></span> : null}
                    </li>
                  );
                  return (
                    <li key={activity.id} className="min-w-0">
                      <WorkoutCard>
                        <WorkoutCardHeader href={href} aside={formatDuration(activity.durationSec)}>
                          {activity.title}
                        </WorkoutCardHeader>
                        <WorkoutCardMeta>
                          {date}
                        </WorkoutCardMeta>
                        {url || stravaConnected ? <div className="mt-2">
                          <StravaUploadStatus url={url} compact />
                        </div> : null}
                        <WorkoutCardProfile position="inline">
                          {profile}
                        </WorkoutCardProfile>
                        {activity.notes ? <WorkoutCardSummary lines={1}>{activity.notes}</WorkoutCardSummary> : null}
                        <WorkoutCardFooter
                          metrics={[
                            { label: 'Training load', value: formatTss(activity.tss), hideLabel: true },
                            ...(activity.distanceMeters === null ? [] : [{ label: 'Distance', value: formatDistance(activity.distanceMeters), hideLabel: true }]),
                            ...(power == null
                              ? heartRate == null ? [] : [{ label: 'Average heart rate', value: `${heartRate}\u00A0bpm`, hideLabel: true }]
                              : [{ label: 'Average power', value: <><PowerValue watts={power} ftp={activityFeed.ftpWatts} />&nbsp;W</>, hideLabel: true }]),
                          ]}
                        />
                      </WorkoutCard>
                    </li>
                  );
                })}
              </Grid>
            </section>
          ))}
          {activityFeed.totalPages > 1 ? (
            <nav aria-label="Activity pages" className="flex flex-wrap items-center justify-between gap-3 max-md:[&>a]:min-h-11">
              {activityFeed.page > 1 ? <ActionLink href={getActivityHref(filters, activityFeed.page - 1)} tone="secondary">{filters.sort === 'newest' ? 'Newer' : 'Previous'}</ActionLink> : <span />}
              <span className="data text-sm text-[var(--text-secondary)]">Page {activityFeed.page} of {activityFeed.totalPages}</span>
              {activityFeed.page < activityFeed.totalPages ? <ActionLink href={getActivityHref(filters, activityFeed.page + 1)} tone="secondary">{filters.sort === 'newest' ? 'Older' : 'Next'}</ActionLink> : <span />}
            </nav>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

function ActivityList({ children, label }: { children: React.ReactNode; label: string }) {
  return <ul aria-label={label} className="border-t border-[var(--border)]">{children}</ul>;
}

function ActivityEmptyState({ clearHref }: { clearHref: string | null }) {
  if (clearHref) {
    return (
      <EmptyState
        title="No activities match"
        description="Try a different workout or ride name."
        action={<Link href={clearHref} className={`${secondaryButtonClassName} max-md:min-h-11`}>Clear search</Link>}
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

function groupByMonth<T extends { day: string }>(activities: T[]) {
  const months = new Map<string, { key: string; label: string; activities: T[] }>();
  for (const activity of activities) {
    const key = activity.day.slice(0, 7);
    const month = months.get(key);
    if (month) month.activities.push(activity);
    else months.set(key, { key, label: format(fromDayKey(activity.day), 'MMMM yyyy'), activities: [activity] });
  }
  return [...months.values()];
}
