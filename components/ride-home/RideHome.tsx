import { format } from 'date-fns';
import { ArrowRight, ArrowUpRight, Bike, ChartNoAxesColumnIncreasing, Play } from 'lucide-react';
import Link from 'next/link';
import { ViewTransition } from 'react';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { StravaPostAction } from '@/components/StravaPostAction';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { buttonFocusClassName, ghostButtonClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { RidgeField, RidgeStrip } from '@/components/welcome/RidgeField';
import { SetupGuide } from '@/components/ride-home/SetupGuide';
import { TrainerHint } from '@/components/ride-home/TrainerHint';
import { communityWorkoutHref, communityWorkoutsHref, myWorkoutHref } from '@/lib/athlete-workouts-navigation';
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

function RideChoices({ workouts, community, newRider, serverBluetooth }: Pick<HomeDashboard, 'workouts' | 'community' | 'newRider'> & { serverBluetooth: BluetoothBlocker | null }) {
  const rows = newRider ? community : workouts;
  return (
    <div className="workspace-container ride-home__choices">
      <section className="ride-home__card ride-glass" aria-labelledby="free-ride-heading">
        <div className="ride-home__card-heading">
          <span className="ride-home__icon"><Bike size={20} strokeWidth={1.6} aria-hidden="true" /></span>
          <div><h2 id="free-ride-heading">Free ride</h2><p>No workout, just ride</p></div>
        </div>
        <p>Set your own pace. Your recording saves when you finish.</p>
        <TrainerHint serverBluetooth={serverBluetooth} />
        <div className="ride-home__road"><RidgeStrip /></div>
        <Link href={`${FREE_RIDE_PATH}?from=home`} className={`${primaryButtonClassName} ride-action ride-home__primary`}>
          <Play size={14} fill="currentColor" stroke="none" aria-hidden="true" /> Start free ride
        </Link>
      </section>
      <section className="ride-home__card ride-glass" aria-labelledby="workout-heading">
        <div className="ride-home__card-heading">
          <span className="ride-home__icon"><ChartNoAxesColumnIncreasing size={20} strokeWidth={1.6} aria-hidden="true" /></span>
          <div><h2 id="workout-heading">Workout</h2><p>Structured intervals, ERG on your trainer</p></div>
          <Link href={libraryHref} className={quiet}>Library <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        <div className="ride-home__list">
          <h3>{newRider ? 'New in Community' : 'Your workouts'}</h3>
          {rows.length === 0 ? <p>{newRider ? 'Community workouts will appear here.' : 'Your saved workouts will appear here.'}</p> : (
            <ul>
              {rows.map((workout) => (
                <li key={workout.id} className="ride-home__workout">
                  <Link href={newRider ? communityWorkoutHref(workout.id) : myWorkoutHref(workout.id)}
                    className={`ride-home__workout-link ${buttonFocusClassName}`}>
                    <strong>{workout.title}</strong>
                    <span className="data">
                      {formatDuration(workout.durationSec)}
                      {workout.day ? <> · {'edited' in workout ? (workout.edited ? 'Edited ' : 'Saved ') : 'Shared '}
                        <time dateTime={workout.day}>{shortDate(workout.day)}</time></> : null}
                    </span>
                  </Link>
                  <div className="ride-home__mini">
                    {workout.profile.length ? <CatalogProfile steps={expandProfile(workout.profile)} idPrefix={`ride-home-${workout.id}`}
                      label={`${workout.title} intensity profile`} /> : null}
                  </div>
                  <WorkoutStartChooser
                    workout={{ title: workout.title, durationSec: workout.durationSec, sport: workout.sport, status: 'planned', hasSteps: workout.profile.length > 0 }}
                    source={{ kind: newRider ? 'community' : 'workout', id: workout.id, from: 'home' }}
                    triggerAriaLabel={`Start ${workout.title}`} triggerClassName={`ride-home__play ${buttonFocusClassName}`} iconOnly
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="ride-home__card-footer">
          <Link href={libraryHref} className={`${secondaryButtonClassName} ride-secondary`}>Browse workouts</Link>
          {!newRider ? <Link href={communityWorkoutsHref()} className={quiet}>Community <ArrowRight size={14} aria-hidden="true" /></Link> : null}
        </div>
      </section>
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
          <p className="ride-lede">Pick a workout for structured intervals, or just get on and ride.</p>
        </div>
        <RideChoices {...dashboard} serverBluetooth={serverBluetooth} />
        <SetupGuide ftpWatts={ftpWatts} stravaConnected={stravaConnected} serverBluetooth={serverBluetooth} />
      </section>
      <div className="ride-home__sheet"><RecentRides {...dashboard} /></div>
    </div>
  );
}
