import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { ActionLink, EmptyState, PageShell, TopBar } from '@/components/ui';
import { SignOutButton } from '@/components/SignOutButton';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { getCurrentUser } from '@/lib/auth-session';
import { loginPathFor } from '@/lib/auth-callback';
import { rideSessionPath } from '@/lib/ride/launch';
import { parseBackOrigin, resolveBackTarget, resolveStartedBackTarget, withBackOrigin } from '@/lib/app-navigation';
import { rideWorkoutService } from '@/lib/ride/ride-workout-service';
import { RideClient } from './RideClient';

export const metadata: Metadata = { title: 'Ride' };

export default async function AthleteRidePage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ from?: string; calendar?: string }>;
}) {
  const { sessionId } = await params;
  const { from, calendar } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(loginPathFor(rideSessionPath(Number(sessionId), from, calendar)));

  const parsedSessionId = Number(sessionId);
  if (!Number.isInteger(parsedSessionId) || parsedSessionId <= 0) notFound();

  const loaded = await rideWorkoutService.load(user.id, parsedSessionId);
  if (!loaded.ok && loaded.reason === 'missing') {
    // A ride link can arrive from another browser or the desktop app, so name the account and offer to switch.
    const back = resolveStartedBackTarget(from);
    return (
      <PageShell size="wide">
        <TopBar back={back} title="Ride" />
        <div className="flex flex-col gap-6">
          <UnsavedRidesNotice userId={user.id} />
          <EmptyState
            title="Can’t open this ride"
            description={<>This workout isn’t in the account you’re signed in to (<span className="text-[var(--text-secondary)]">{user.email}</span>), or it was removed. If you started it with another account, sign out and sign in with that one.</>}
            action={<SignOutButton signedOutPath={loginPathFor(rideSessionPath(parsedSessionId, from, calendar))} />}
          />
        </div>
      </PageShell>
    );
  }

  if (!loaded.ok) {
    const back = resolveBackTarget({ route: 'session-ride', sessionId: parsedSessionId, from, calendar });
    if (loaded.reason === 'not-biking') {
      const { canFollowAlong } = loaded;
      return (
        <PageShell size="wide">
          <TopBar back={back} title={`Ride ${loaded.title}`} />
          <EmptyState
            title="Trainer rides are for bike workouts"
            description={canFollowAlong ? 'Time this workout block by block.' : 'Open the workout page to check the plan.'}
            action={(
              <ActionLink href={withBackOrigin(`/athlete/${canFollowAlong ? 'live' : 'session'}/${parsedSessionId}`, parseBackOrigin('session-live', from), calendar)}>
                {canFollowAlong ? 'Use the block timer' : 'Open workout'}
              </ActionLink>
            )}
          />
        </PageShell>
      );
    }
    return (
      <PageShell size="wide">
        <TopBar back={back} title={`Ride ${loaded.title}`} />
        <UnsavedRidesNotice userId={user.id} />
        <EmptyState
          title={loaded.reason === 'skipped' ? 'Workout skipped' : 'Workout already done'}
          description={loaded.reason === 'skipped' ? 'Choose Plan again on the workout page before you ride it.' : 'This workout already has a saved result.'}
        />
      </PageShell>
    );
  }

  const { workout } = loaded;
  return (
    <RideClient
      userId={user.id}
      workout={workout}
      ftpWatts={workout.plan.ftpWatts}
      back={workout.notPlanned ? resolveStartedBackTarget(from) : resolveBackTarget({ route: 'session-ride', sessionId: workout.sessionId, from, calendar })}
      linkOrigin={{ from: from ?? null, calendar: calendar ?? null }}
      heartRateMaxBpm={loaded.heartRateMaxBpm}
    />
  );
}
