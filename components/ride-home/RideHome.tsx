import { format } from 'date-fns';
import { ArrowRight, ArrowUpRight, Bike, Play } from 'lucide-react';
import Link from 'next/link';
import { LinkProgress } from '@/components/LinkProgress';
import { ViewTransition } from 'react';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { StravaPostAction } from '@/components/StravaPostAction';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { compactSecondaryButtonClassName, ghostButtonClassName, primaryButtonClassName } from '@/components/ui';
import { RidgeField, RidgeStrip } from '@/components/welcome/RidgeField';
import { SetupGuide } from '@/components/ride-home/SetupGuide';
import { TrainerHint } from '@/components/ride-home/TrainerHint';
import type { athleteService } from '@/lib/athlete-service';
import { fromDayKey } from '@/lib/day-key';
import { formatDurationExact } from '@/lib/format-duration';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';

type HomeDashboard = NonNullable<Awaited<ReturnType<typeof athleteService.loadHomeDashboard>>>;
const libraryHref = '/athlete/workouts?tab=library';
const quiet = `${ghostButtonClassName('compact')} ride-quiet`;

function shortDate(day: string, pattern = 'd MMM') {
  return format(fromDayKey(day), pattern);
}

// Background motion for the Workouts card: interval bars in zone colours, not real data.
const intervalZones = [1, 2, 3, 2, 4, 2, 4, 2, 5, 2, 5, 2, 3, 1];

function RideChoices({ serverBluetooth }: { serverBluetooth: BluetoothBlocker | null }) {
  return (
    <div className="workspace-container ride-home__choices">
      <div className="ride-home__cards">
        <section className="ride-home__card" aria-labelledby="free-ride-heading">
          <div className="ride-home__motion ride-home__motion--road" aria-hidden="true">
            <svg viewBox="0 0 260 200" preserveAspectRatio="xMaxYMax slice">
              <circle cx="197" cy="65" r="32" fill="#ffcd87" />
              <path fill="#34899b" d="M0 138 93 84 116 92 164 55 188 79 201 75 260 112V200H0Z" />
              <path fill="#1a6378" d="M0 155 74 102 112 123 145 96 171 106 226 71 260 92V200H0Z" />
              <path fill="#103f54" d="M0 173 83 125 149 148 212 111 260 102V200H0Z" />
              <path fill="#082637" d="M0 200Q174 180 260 130V200Z" />
            </svg>
            <div><RidgeStrip /><RidgeStrip /></div>
          </div>
          <div className="ride-home__card-body">
            <div className="ride-home__card-text">
              <h2 id="free-ride-heading">Free ride</h2>
              <p>Control your own effort.</p>
            </div>
            <Link href={`${FREE_RIDE_PATH}?from=home`} className={`${primaryButtonClassName} relative ride-action ride-home__cta ride-home__primary`}>
              <Play size={14} fill="currentColor" stroke="none" aria-hidden="true" /> Start free ride
              <LinkProgress />
            </Link>
          </div>
        </section>
        <section className="ride-home__card" aria-labelledby="workout-heading">
          <div className="ride-home__motion ride-home__motion--intervals" aria-hidden="true">
            {intervalZones.map((zone, index) => <i key={index} data-zone={zone} style={{ animationDelay: `${index * -0.35}s` }} />)}
          </div>
          <div className="ride-home__card-body">
            <div className="ride-home__card-text">
              <h2 id="workout-heading">Workouts</h2>
              <p>Ride intervals with power targets.</p>
            </div>
            <Link href={libraryHref} className={`${primaryButtonClassName} relative ride-action ride-home__cta`}>
              Browse workouts <ArrowRight size={14} aria-hidden="true" />
              <LinkProgress />
            </Link>
          </div>
        </section>
      </div>
      <TrainerHint serverBluetooth={serverBluetooth} />
    </div>
  );
}

function RecentRides({ recentActivities, ftpWatts }: Pick<HomeDashboard, 'recentActivities' | 'ftpWatts'>) {
  return (
    <section aria-labelledby="ride-home-recent" className="workspace-container">
      <div className="ride-home__recent-heading">
        <h2 id="ride-home-recent">Recent rides</h2>
        {recentActivities.length > 0 ? <Link href="/athlete/activity" className={quiet}>All activities <ArrowRight size={14} aria-hidden="true" /></Link> : null}
      </div>
      {recentActivities.length === 0 ? <p className="ride-home__empty">No saved rides yet.</p> : (
        <ul className="ride-home__rides">
          {recentActivities.map((ride) => {
            const href = `/athlete/session/${ride.sessionId}?from=home`;
            const watts = ride.trace?.averagePowerWatts ?? null;
            const strava = ride.strava;
            return (
              <li key={ride.id} className="ride-home__ride">
                <Link href={href} className="ride-home__ride-link">
                  <span className="ride-home__ride-icon"><Bike size={15} aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <ViewTransition name={`activity-title-${ride.sessionId}`} default="none" share="activity-title">
                      <span className="block [overflow-wrap:anywhere] text-sm font-medium text-[var(--text)]">{ride.title}</span>
                    </ViewTransition>
                    <time className="block text-xs text-[var(--text-muted)]" dateTime={ride.day}>{shortDate(ride.day, 'EEE d MMM')}</time>
                  </span>
                </Link>
                <div className="ride-home__trace min-w-0">
                  {ride.trace ? <ActivityCardTrace trace={ride.trace} bands={ride.bands} ftpWatts={ftpWatts} label={ride.title} /> : null}
                </div>
                <div className="ride-home__ride-metrics data">
                  <span className="text-[var(--text)]">{formatDurationExact(ride.durationSec)}</span>
                  {watts !== null ? <span>{watts}&nbsp;W avg</span> : null}
                </div>
                <div className="ride-home__strava" data-processing={strava?.kind === 'processing' || undefined}>
                  {strava?.kind === 'posted' ? (
                    <a href={strava.url} target="_blank" rel="noreferrer" aria-label={`On Strava: ${ride.title}, opens in a new tab`} className={compactSecondaryButtonClassName}>
                      On Strava <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  ) : strava ? (
                    <StravaPostAction activityId={ride.id} returnPath={`${href}&post=strava`}
                      tone={strava.kind === 'processing' ? 'quiet' : 'compact'}
                      triggerLabel={strava.kind === 'processing' ? 'Processing' : 'Upload'}
                      triggerAriaLabel={strava.kind === 'processing' ? `Check Strava upload for ${ride.title}` : `Upload ${ride.title} to Strava`}
                    />
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function RideHome({ dashboard, userId, serverBluetooth }: { dashboard: HomeDashboard; userId: number; serverBluetooth: BluetoothBlocker | null }) {
  const { ftpWatts, stravaConnected } = dashboard;
  return (
    <div className="ride-home">
      <section className="ride-home__hero ride-hero" aria-labelledby="ride-home-title">
        <RidgeField placement="hero" />
        <div className="workspace-container ride-home__intro">
          <UnsavedRidesNotice userId={userId} home />
          <h1 id="ride-home-title">Start a ride</h1>
        </div>
        <RideChoices serverBluetooth={serverBluetooth} />
        <SetupGuide ftpWatts={ftpWatts} stravaConnected={stravaConnected} serverBluetooth={serverBluetooth} />
      </section>
      <div className="ride-home__sheet"><RecentRides {...dashboard} /></div>
    </div>
  );
}
