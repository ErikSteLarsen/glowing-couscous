import { ViewTransition } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { format } from 'date-fns';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { SportIcon } from '@/components/tempobuilder/SportBadge';
import { ghostButtonClassName, sectionHeadingClassName, Surface } from '@/components/ui';
import type { athleteService } from '@/lib/athlete-service';
import { formatDuration } from '@/lib/format-duration';
import { formatTss } from '@/lib/session-load';
import { getSportLabel } from '@/lib/sport';
import { fromDayKey } from '@/lib/training-load';

type RecentActivities = NonNullable<Awaited<ReturnType<typeof athleteService.loadHomeDashboard>>>['recentActivities'];

export function RecentHomeActivity({ activities, ftpWatts }: { activities: RecentActivities; ftpWatts: number | null }) {
  return (
    <div data-home-enter>
      <Surface aria-labelledby="recent-activity-heading" className="home-spotlight min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <h2 id="recent-activity-heading" className={sectionHeadingClassName}>Recent activity</h2>
          <Link href="/athlete/activity" className={`${ghostButtonClassName('compact')} min-h-11`}>
            All activity
            <ArrowRight aria-hidden="true" size={14} strokeWidth={1.8} />
          </Link>
        </div>

        {activities.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--text-secondary)]">Finished workouts and logged activities will appear here.</p>
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {activities.map((activity) => (
              <li key={activity.id} className="min-w-0">
                <Link
                  href={`/athlete/session/${activity.sessionId}?from=home`}
                  className="group -mx-2 grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-2 py-2.5 text-sm transition-colors hover:bg-[var(--raised)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] sm:gap-x-4 md:grid-cols-[auto_minmax(0,1fr)_minmax(90px,164px)_minmax(110px,auto)]"
                >
                  <span className="grid size-8 place-items-center rounded-lg border border-[var(--border)] text-[var(--text-secondary)]">
                    <SportIcon sport={activity.sport} />
                  </span>
                  <span className="min-w-0">
                    <ViewTransition name={`activity-title-${activity.sessionId}`} default="none" share="activity-title">
                      <span className="block truncate font-medium text-[var(--text)]">{activity.title}</span>
                    </ViewTransition>
                    <span className="block text-xs leading-relaxed text-[var(--text-muted)]">
                      <time dateTime={activity.day}>{format(fromDayKey(activity.day), 'EEE d MMM')}</time> · {getSportLabel(activity.sport)} · {activity.source}
                    </span>
                    {activity.trace ? null : <span className="block text-xs text-[var(--text-muted)] md:hidden">No recorded trace</span>}
                  </span>
                  <span className="home-profile-preview hidden min-w-0 md:block">
                    {activity.trace ? (
                      <ActivityCardTrace trace={activity.trace} bands={[]} ftpWatts={ftpWatts} label={activity.title} />
                    ) : (
                      <span className="text-xs text-[var(--text-muted)]">No recorded trace</span>
                    )}
                  </span>
                  <span className="data text-right text-xs text-[var(--text-secondary)] sm:text-sm">
                    <span className="block text-[var(--text)]">{formatDuration(activity.durationSec)}</span>
                    <span className="block">
                      {activity.loadAvailable ? formatTss(activity.tss) : '– TSS'}
                      {activity.compliancePct !== null ? <span className="hidden lg:inline"> · {activity.compliancePct}% of plan</span> : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Surface>
    </div>
  );
}
