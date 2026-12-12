import { format } from 'date-fns';
import { ArrowRight, ArrowUpRight, Bike, Play } from 'lucide-react';
import Link from 'next/link';
import { ViewTransition, type ReactNode } from 'react';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { StravaPostAction } from '@/components/StravaPostAction';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { Surface, buttonFocusClassName, ghostButtonClassName, primaryButtonClassName, secondaryButtonClassName, sectionHeadingClassName } from '@/components/ui';
import { RidgeField } from '@/components/welcome/RidgeField';
import { RideHomeCommunity } from '@/components/ride-home/RideHomeCommunity';
import { communityWorkoutsHref, myWorkoutHref, myWorkoutsHref } from '@/lib/athlete-workouts-navigation';
import type { athleteService } from '@/lib/athlete-service';
import { expandProfile } from '@/lib/compact-profile';
import { fromDayKey } from '@/lib/day-key';
import { formatDuration, formatDurationExact } from '@/lib/format-duration';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';
import type { WorkoutCardRecord } from '@/lib/workout-card';

type HomeDashboard = NonNullable<Awaited<ReturnType<typeof athleteService.loadHomeDashboard>>>;
const freeRideHref = `${FREE_RIDE_PATH}?from=home`;
const primary = `${primaryButtonClassName} ride-home__primary min-h-11`;
const secondary = `${secondaryButtonClassName} min-h-11`;
const quiet = ghostButtonClassName('compact');

function shortDate(day: string, pattern = 'd MMM') {
  return format(fromDayKey(day), pattern);
}

function WorkoutProfile({ workout, hero = false }: { workout: WorkoutCardRecord; hero?: boolean }) {
  if (!workout.profile.length) return null;
  return <CatalogProfile
    steps={expandProfile(workout.profile)}
    idPrefix={`ride-home-${workout.id}`}
    label={`${workout.title} intensity profile`}
    className={hero ? 'ride-home__hero-profile' : 'ride-home__mini-profile'}
  />;
}

function Hero({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <Surface aria-labelledby="ride-home-hero" className="ride-home__hero">
      <RidgeField placement="hero" />
      <div className="ride-home__hero-heading">
        <p className="text-[13px] font-semibold text-[var(--brand)]">{eyebrow}</p>
        <h2 id="ride-home-hero" className="ride-home__title">{title}</h2>
      </div>
      {children}
    </Surface>
  );
}

function FreeRideHero({ welcome }: { welcome: boolean }) {
  return (
    <Hero eyebrow={welcome ? 'Welcome to TempoBuilder' : 'Free ride'} title={welcome ? 'Get on the bike.' : 'Ride without a plan.'}>
      <p className="max-w-[40ch] text-sm leading-relaxed text-[var(--text-secondary)]">
        {welcome ? 'Start a free ride now, or pick a workout from the library.' : 'Ride at your own pace. Save your recording when you finish.'}
      </p>
      <div className="ride-home__hero-actions">
        <Link href={freeRideHref} className={primary}><Play size={14} fill="currentColor" aria-hidden="true" /> Start free ride</Link>
        {welcome ? <Link href="/athlete/workouts?tab=library" className={secondary}>Browse workouts</Link> : null}
      </div>
    </Hero>
  );
}

function SetupCard({ stravaConnected, ftpWatts }: Pick<HomeDashboard, 'stravaConnected' | 'ftpWatts'>) {
  if (stravaConnected && ftpWatts !== null) return null;
  return (
    <Surface className="ride-home__setup" aria-labelledby="ride-home-setup">
      <h2 id="ride-home-setup" className="sr-only">Optional setup</h2>
      <ul className="w-full divide-y divide-[var(--border)]">
        {!stravaConnected ? (
          <li className="flex items-center justify-between gap-3 py-2">
            <div>
              <p className="text-sm font-medium text-[var(--text)]">Connect Strava</p>
              <p className="text-xs text-[var(--text-muted)]">Optional · upload rides when you finish</p>
            </div>
            <Link href="/settings#connections" aria-label="Connect Strava" className={`${quiet} min-h-11`}>Connect</Link>
          </li>
        ) : null}
        {ftpWatts === null ? (
          <li className="flex items-center justify-between gap-3 py-2">
            <div>
              <p className="text-sm font-medium text-[var(--text)]">Set your FTP</p>
              <p className="text-xs text-[var(--text-muted)]">Workouts use a percentage of your FTP</p>
            </div>
            <Link href="/profile#cycling" aria-label="Set your FTP" className={`${quiet} min-h-11`}>Set</Link>
          </li>
        ) : null}
      </ul>
    </Surface>
  );
}

function SectionHeader({ id, title, href, link }: { id: string; title: string; href?: string; link?: string }) {
  return (
    <div className="ride-home__section-heading">
      <h2 className={sectionHeadingClassName} id={id}>{title}</h2>
      {href ? <Link href={href} className={`${quiet} max-md:min-h-11`} aria-label={`${link}: ${title}`}>{link} <ArrowRight size={13} aria-hidden="true" /></Link> : null}
    </div>
  );
}

function RecentRides({ recentActivities, ftpWatts, stravaConnected }: Pick<HomeDashboard, 'recentActivities' | 'ftpWatts' | 'stravaConnected'>) {
  return (
    <Surface aria-labelledby="ride-home-recent" className="ride-home__section">
      <SectionHeader id="ride-home-recent" title="Recent rides" href="/athlete/activity" link="All" />
      <ul className="ride-home__rides divide-y divide-[var(--border)]" data-strava={stravaConnected || undefined}>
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
              {ride.trace ? (
                <div className="ride-home__trace min-w-0">
                  <ActivityCardTrace trace={ride.trace} bands={ride.bands} ftpWatts={ftpWatts} label={ride.title} />
                </div>
              ) : null}
              <div className="ride-home__ride-metrics data">
                <span className="text-[var(--text)]">{formatDurationExact(ride.durationSec)}</span>
                {watts !== null ? <span>{watts}&nbsp;W avg</span> : null}
              </div>
              {strava ? (
                <div className="ride-home__strava">
                  {strava.kind === 'posted' ? (
                    <a href={strava.url} target="_blank" rel="noreferrer" className={`inline-flex min-h-11 items-center gap-0.5 rounded-lg px-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] ${buttonFocusClassName}`}>
                      On Strava <ArrowUpRight size={12} aria-hidden="true" />
                    </a>
                  ) : (
                    <StravaPostAction activityId={ride.id} returnPath={`${href}&post=strava`}
                      tone={strava.kind === 'processing' ? 'quiet' : 'compact'}
                      triggerLabel={strava.kind === 'processing' ? 'Processing' : 'Upload'}
                      triggerAriaLabel={strava.kind === 'processing' ? `Check Strava upload for ${ride.title}` : `Upload ${ride.title} to Strava`}
                    />
                  )}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </Surface>
  );
}

export function RideHome({ dashboard, userId }: { dashboard: HomeDashboard; userId: number }) {
  const { firstRide, rideAgain, workouts, community, recentActivities, ftpWatts, stravaConnected } = dashboard;
  return (
    <main className="ride-home">
      <h1 className="sr-only">Ride</h1>
      <UnsavedRidesNotice userId={userId} home />
      {rideAgain ? (
        <>
          <Hero eyebrow="Ride again" title={rideAgain.title}>
            <p className="data text-[13px] text-[var(--text-secondary)]">
              <strong className="font-medium text-[var(--text)]">{formatDuration(rideAgain.durationSec)}</strong> · Last ridden{' '}
              <time dateTime={rideAgain.day}>{shortDate(rideAgain.day, 'EEE d MMM')}</time>
            </p>
            <WorkoutProfile workout={rideAgain} hero />
            <div className="ride-home__hero-actions">
              <WorkoutStartChooser
                workout={{ title: rideAgain.title, durationSec: rideAgain.durationSec, sport: rideAgain.sport, status: 'planned', hasSteps: true }}
                source={{ kind: 'replay', id: rideAgain.id, from: 'home' }}
                triggerClassName={primary}
              />
            </div>
          </Hero>
          <Surface className="ride-home__free-row" aria-labelledby="ride-home-free">
            <div>
              <h2 id="ride-home-free" className="text-[15px] font-semibold text-[var(--text)]">Free ride</h2>
              <p className="text-xs text-[var(--text-muted)]">No workout, just ride</p>
            </div>
            <Link href={freeRideHref} aria-label="Start free ride" className={secondary}><Play size={13} aria-hidden="true" /> Start</Link>
          </Surface>
        </>
      ) : (
        <div className="ride-home__first">
          <FreeRideHero welcome={firstRide} />
          {firstRide ? <SetupCard stravaConnected={stravaConnected} ftpWatts={ftpWatts} /> : null}
        </div>
      )}

      {workouts.length > 0 ? (
        <Surface aria-labelledby="ride-home-workouts" className="ride-home__section">
          <SectionHeader id="ride-home-workouts" title="Your workouts" href={myWorkoutsHref()} link="Library" />
          <ul className="ride-home__workouts ride-home__workouts--saved">
            {workouts.map((workout) => (
              <li key={workout.id}>
                <Link href={myWorkoutHref(workout.id)} className={`ride-home__workout ${buttonFocusClassName}`}>
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-[var(--text)]">{workout.title}</p>
                    <p className="data text-xs text-[var(--text-muted)]">
                      {formatDuration(workout.durationSec)} · {workout.edited ? 'Edited' : 'Saved'}{' '}
                      <time className="whitespace-nowrap" dateTime={workout.day}>{shortDate(workout.day)}</time>
                    </p>
                  </div>
                  <WorkoutProfile workout={workout} />
                </Link>
              </li>
            ))}
          </ul>
        </Surface>
      ) : null}

      {firstRide || community.length > 0 ? (
        <Surface aria-labelledby="ride-home-community" className="ride-home__section">
          <SectionHeader id="ride-home-community" title="Community" href={firstRide ? undefined : communityWorkoutsHref()} link="Library" />
          <RideHomeCommunity workouts={community.map((workout) => ({ ...workout, dateLabel: workout.day ? shortDate(workout.day) : null }))} />
        </Surface>
      ) : null}

      {recentActivities.length > 0
        ? <RecentRides recentActivities={recentActivities} ftpWatts={ftpWatts} stravaConnected={stravaConnected} />
        : null}
    </main>
  );
}
