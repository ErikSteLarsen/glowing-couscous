import { format } from 'date-fns';
import { ArrowRight, ArrowUpRight, Bike, Play } from 'lucide-react';
import Link from 'next/link';
import { ViewTransition } from 'react';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { StravaPostAction } from '@/components/StravaPostAction';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { buttonFocusClassName, ghostButtonClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { RidgeField, RidgeStrip } from '@/components/welcome/RidgeField';
import { SetupGuide } from '@/components/ride-home/SetupGuide';
import { TrainerHint } from '@/components/ride-home/TrainerHint';
import type { athleteService } from '@/lib/athlete-service';
import { expandProfile } from '@/lib/compact-profile';
import { fromDayKey } from '@/lib/day-key';
import { formatDuration, formatDurationExact } from '@/lib/format-duration';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';

type HomeDashboard = NonNullable<Awaited<ReturnType<typeof athleteService.loadHomeDashboard>>>;
const libraryHref = '/athlete/workouts?tab=library';
const quiet = `${ghostButtonClassName('compact')} ride-quiet`;

function shortDate(day: string, pattern = 'd MMM') {
  return format(fromDayKey(day), pattern);
}

// Shown on the Workouts card when there is no saved workout to draw.
const sampleProfile = [1, 2, 2, 4, 1, 4, 1, 4, 1, 5, 1, 5, 2, 1];

function RideChoices({ workouts, serverBluetooth }: Pick<HomeDashboard, 'workouts'> & { serverBluetooth: BluetoothBlocker | null }) {
  const latest = workouts[0];
  return (
    <div className="workspace-container ride-home__choices">
      <div className="ride-home__cards">
        <section className="ride-home__card" aria-labelledby="free-ride-heading">
          <div className="ride-home__visual ride-home__visual--road" aria-hidden="true"><RidgeStrip /></div>
          <div className="ride-home__card-body">
            <div className="ride-home__card-text">
              <h2 id="free-ride-heading">Free ride</h2>
              <p>No plan, ride at your own pace</p>
            </div>
            <Link href={`${FREE_RIDE_PATH}?from=home`} className={`${primaryButtonClassName} ride-action ride-home__cta ride-home__primary`}>
              <Play size={14} fill="currentColor" stroke="none" aria-hidden="true" /> Start free ride
            </Link>
          </div>
        </section>
        <section className="ride-home__card" aria-labelledby="workout-heading">
          <div className="ride-home__visual" aria-hidden="true">
            {latest?.profile.length ? (
              <CatalogProfile steps={expandProfile(latest.profile)} idPrefix={`ride-home-${latest.id}`} label={`${latest.title} intensity profile`} />
            ) : (
              <span className="ride-home__sample">
                {sampleProfile.map((zone, index) => <i key={index} data-zone={zone} />)}
              </span>
            )}
          </div>
          <div className="ride-home__card-body">
            <div className="ride-home__card-text">
              <h2 id="workout-heading">Workouts</h2>
              <p title={latest ? latest.title : undefined}>{latest ? <>Latest: {latest.title} · {formatDuration(latest.durationSec)}</> : 'Structured intervals, ERG on your trainer'}</p>
            </div>
            <Link href={libraryHref} className={`${secondaryButtonClassName} ride-action ride-secondary ride-home__cta`}>
              Browse workouts <ArrowRight size={14} aria-hidden="true" />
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
      {recentActivities.length === 0 ? <p className="ride-home__empty">Your rides show up here after you save one.</p> : (
        <ul className="ride-home__rides">
          {recentActivities.map((ride) => {
            const href = `/athlete/session/${ride.sessionId}?from=home`;
            const watts = ride.trace?.averagePowerWatts ?? null;
            const strava = ride.strava;
            return (
              <li key={ride.id} className="ride-home__ride">
                <Link href={href} className={`ride-home__ride-link rounded-lg ${buttonFocusClassName}`}>
                  <span className="ride-home__ride-icon"><Bike size={15} aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <ViewTransition name={`activity-title-${ride.sessionId}`} default="none" share="activity-title">
                      <span className="block break-words text-sm font-medium text-[var(--text)]">{ride.title}</span>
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
                    <a href={strava.url} target="_blank" rel="noreferrer" aria-label={`${ride.title} on Strava, opens in a new tab`} className={`inline-flex min-h-11 items-center gap-0.5 rounded-lg px-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] ${buttonFocusClassName}`}>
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
  const { newRider, ftpWatts, stravaConnected } = dashboard;
  return (
    <div className="ride-home">
      <section className="ride-home__hero ride-hero" aria-labelledby="ride-home-title">
        <RidgeField placement="hero" />
        <div className="workspace-container ride-home__intro">
          <UnsavedRidesNotice userId={userId} home />
          <p className="ride-eyebrow">{newRider ? 'Welcome to TempoBuilder' : 'Ride'}</p>
          <h1 id="ride-home-title">{newRider ? 'Get on the bike.' : 'Ready to ride?'}</h1>
        </div>
        <RideChoices workouts={dashboard.workouts} serverBluetooth={serverBluetooth} />
        <SetupGuide ftpWatts={ftpWatts} stravaConnected={stravaConnected} serverBluetooth={serverBluetooth} />
      </section>
      <div className="ride-home__sheet"><RecentRides {...dashboard} /></div>
    </div>
  );
}
