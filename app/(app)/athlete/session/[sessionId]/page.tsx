import { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { after } from 'next/server';
import { EmptyState, PageShell, Surface, TopBar, sectionHeadingClassName } from '@/components/ui';
import { MetricText } from '@/components/tempobuilder/MetricText';
import { StatusBadge } from '@/components/tempobuilder/StatusBadge';
import { getCurrentUser } from '@/lib/auth-session';
import { athleteService } from '@/lib/athlete-service';
import { formatDuration, formatDurationExact } from '@/lib/format-duration';
import { formatTss } from '@/lib/session-load';
import { hasOnlyActivityTotals } from '@/lib/activity-source';
import { parseBackOrigin, resolveBackTarget, resolveStartedBackTarget, withBackOrigin } from '@/lib/app-navigation';
import { SessionDetailClient } from './SessionDetailClient';
import { isRecordedOutcome } from '@/lib/athlete-completion-service';
import { LogCompletionLink, SessionHeaderActions } from './SessionActions';
import { accountService } from '@/lib/account-service';
import { formatSessionWhen } from '@/lib/session-display';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { RideParts } from '@/components/RideParts';
import { RecordedActivityReview } from '@/components/RecordedActivityReview';
import { buildWorkoutProfile } from '@/lib/workout-profile';
import { SessionBlockDetails, SessionStructureProvider, SessionWorkoutProfileCard } from '@/components/SessionStructure';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { backToLibrarySport } from '@/lib/athlete-workouts-navigation';
import { isStartedWorkout } from '@/lib/started-workout';
import { canStartWorkout } from '@/lib/workout-start';
import { stravaPostService } from '@/lib/strava-post-service';
import { StravaPostAction } from '@/components/StravaPostAction';
import { StravaUploadStatus } from '@/components/StravaUploadStatus';

/**
 * The signed-in athlete's own workout, a started one that isn't saved yet, or
 * neither. Someone else's id reads the same as a missing one.
 */
const loadOwnSession = cache(async (userId: number, sessionId: string) => {
  const parsedSessionId = Number(sessionId);
  if (!Number.isInteger(parsedSessionId) || parsedSessionId <= 0) return null;
  const timeZone = await getRequestTimeZone();
  const detail = await athleteService.loadSessionDetail(userId, parsedSessionId, { timeZone });
  if (detail) return { detail, started: null };
  const started = await athleteService.loadSessionDetail(userId, parsedSessionId, { timeZone, includeUnsaved: true });
  return started ? { detail: null, started } : null;
});

export async function generateMetadata({ params }: { params: Promise<{ sessionId: string }> }): Promise<Metadata> {
  const user = await getCurrentUser();
  if (!user) return { title: 'Workout' };
  const loaded = await loadOwnSession(user.id, (await params).sessionId);
  if (!loaded) notFound();
  return { title: (loaded.detail ?? loaded.started).session.title };
}

export default async function AthleteSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ from?: string; post?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { sessionId } = await params;
  const { from, post } = await searchParams;
  const [loaded, account] = await Promise.all([loadOwnSession(user.id, sessionId), accountService.getAccount(user.id)]);
  if (!loaded) notFound();
  if (loaded.detail === null) {
    const { id, title, sport, status, durationSec, hasSteps } = loaded.started.session;
    return (
      <PageShell size="wide">
        <TopBar back={resolveStartedBackTarget(from)} title={title} />
        <UnsavedRidesNotice userId={user.id} />
        <EmptyState
          title="Workout in progress"
          description="Resume your workout or recover the recording here. Saved rides appear in My activities."
          action={<WorkoutStartChooser workout={{ title, sport, status, durationSec, hasSteps }} source={{ kind: 'session', id, from: parseBackOrigin('session', from) }} />}
        />
      </PageShell>
    );
  }
  const { detail } = loaded;
  const { missingTraceId } = detail.session;
  if (missingTraceId !== null) after(() => athleteService.fillActivityTraces(user.id, [missingTraceId]));

  const stravaPost = detail.session.recordedRideId === null ? null : await stravaPostService.loadForUser(user.id, detail.session.recordedRideId);
  const sessionOrigin = parseBackOrigin('session', from);
  const returnTarget = backToLibrarySport(resolveBackTarget({ route: 'session', from }), detail.session.sport);
  const displayStatus = detail.session.status;
  const { id, workoutTitle: title, sport, status, durationSec, hasSteps } = detail.session;
  const isSkipped = status === 'skipped';
  const unplanned = isStartedWorkout(detail.session);
  const shownTss = unplanned && detail.session.activityDurationSec === null ? null : detail.session.tss;
  const totalsOnly = hasOnlyActivityTotals(detail.session.metricsSource);

  const overviewHeader = (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
      <div>
        <h2 className={sectionHeadingClassName}>Workout overview</h2>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        <div>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Workout length</p>
          <p className="metric-text mt-1 text-[20px] font-semibold text-[var(--text)]">{formatDurationExact(durationSec)}</p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Training load</p>
          <p className="metric-text mt-1 text-[20px] font-semibold text-[var(--text)]">{formatTss(shownTss)}</p>
        </div>
      </div>
    </div>
  );

  const isCompleted = status === 'completed';
  const startable = canStartWorkout({ sport, status, hasSteps });
  const logCompletion = !totalsOnly && !isCompleted && !isSkipped;
  const primary = logCompletion ? (
    <>
      <WorkoutStartChooser
        workout={{ title, sport, status, durationSec, hasSteps }}
        source={{ kind: 'session', id, from: sessionOrigin }}
      />
      <LogCompletionLink tone={startable ? 'secondary' : 'primary'} />
    </>
  ) : stravaPost?.posted ? (
    <StravaUploadStatus url={stravaPost.posted.url} />
  ) : stravaPost?.availability === 'ready' ? (
    <StravaPostAction
      activityId={stravaPost.activityId}
      initial={stravaPost}
      returnPath={withBackOrigin(`/athlete/session/${id}?post=strava`, sessionOrigin)}
      autoOpen={post === 'strava'}
    />
  ) : null;

  const completion = detail.session.isFreeRide ? (
    <SessionDetailClient
      id="session-outcome"
      sessionId={detail.session.id}
      initialDone
      initialNotes={detail.session.notes}
      initialDraft={detail.session.editor}
      performanceProfile={account?.performanceProfile}
      canDeleteActivity={detail.session.deletableActivity !== null}
      isRecorded
    />
  ) : totalsOnly ? null : <SessionDetailClient
    id="session-outcome"
    sessionId={detail.session.id}
    initialDone={detail.session.status === 'completed'}
    isSkipped={isSkipped}
    unplanned={unplanned}
    initialNotes={detail.session.notes}
    initialDraft={detail.session.editor}
    performanceProfile={account?.performanceProfile}
    canDeleteActivity={detail.session.deletableActivity !== null}
    isRecorded={detail.session.status === 'completed' && isRecordedOutcome(detail.session.metricsSource ? { metricsSource: detail.session.metricsSource } : null)}
  />;

  const ftpWatts = account?.performanceProfile.cycling.ftpWatts ?? null;
  const profile = buildWorkoutProfile(detail.session.blocks, { sport, profile: account?.performanceProfile ?? null, ftpWatts });
  const hasProfile = profile.steps.length > 0;
  const structure = <SessionWorkoutProfileCard model={profile} header={overviewHeader} ftpWatts={ftpWatts} title={title} />;

  const headerBar = (
    <TopBar
      back={returnTarget}
      title={detail.session.title}
      titleTransitionName={from === 'home' && detail.session.status === 'completed' ? `activity-title-${id}` : undefined}
      actions={
        <SessionHeaderActions
          sessionId={id}
          title={title}
          primary={primary}
          returnHref={returnTarget.href}
          deleteActivity={detail.session.deletableActivity}
          downloadTcxHref={stravaPost?.hasSamples ? `/api/athlete/activities/${stravaPost.activityId}/tcx` : null}
        />
      }
    />
  );
  const description = detail.session.summary ? (
    <section aria-labelledby="session-description" className="space-y-2">
      <h2 id="session-description" className={sectionHeadingClassName}>Description</h2>
      <p className="max-w-[68ch] whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">{detail.session.summary}</p>
    </section>
  ) : null;

  if (detail.session.recordedRideId !== null && isCompleted) {
    const recordedSec = detail.session.wholeRideDurationSec ?? detail.session.recordedDurationSec ?? durationSec;
    const primaryId = detail.session.activitySessionId;
    const focusId = primaryId !== null && primaryId !== id ? id : null;
    const ride = detail.session.rideOverview;
    const rideParts = ride?.workouts.length ? (
      <Surface aria-labelledby="recorded-ride-heading" className="space-y-1">
        <h2 id="recorded-ride-heading" className={sectionHeadingClassName}>In this ride</h2>
        <RideParts ride={ride} />
      </Surface>
    ) : null;
    return (
      <PageShell size="wide" className="[overflow-wrap:anywhere]">
        {headerBar}
        <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-[var(--text-secondary)]">
          <span>{formatSessionWhen(detail.session.rideDate ?? detail.session.date, detail.session.timeLabel)}</span>
          <StatusBadge status={displayStatus} />
          {stravaPost?.posted ? null : <StravaUploadStatus url={null} />}
          {focusId !== null && primaryId !== null ? (
            <p>
              Part of the ride <Link prefetch={false} href={`/athlete/session/${primaryId}?from=activity`} className="font-medium text-[var(--brand)] underline-offset-4 hover:underline">“{detail.session.activityTitle}”</Link>
            </p>
          ) : null}
        </div>

        <RecordedActivityReview
          key={detail.session.recordedRideId}
          activityId={detail.session.recordedRideId}
          sport={sport}
          durationSec={recordedSec}
          ftpWatts={ftpWatts}
          execution={detail.session.rideExecution}
          overview={ride}
          focusId={focusId}
          tss={formatTss(detail.session.wholeRideTss)}
          side={completion || rideParts ? <>{completion}{rideParts}</> : null}
        />

        {description}
      </PageShell>
    );
  }

  return (
    <PageShell size="wide" className="[overflow-wrap:anywhere]">
      {headerBar}

      <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-[var(--border)] py-3 text-[13px] text-[var(--text-secondary)]">
        <span>{formatSessionWhen(detail.session.date, detail.session.timeLabel)}</span>
        <StatusBadge status={displayStatus} />

        <MetricText>{formatDuration(detail.session.activityDurationSec ?? detail.session.durationSec)}</MetricText>
        <MetricText>{formatTss(shownTss)}</MetricText>
        {detail.session.metricsSource === 'manual-planned' ? <span className="text-[12px]">Estimated</span> : null}
        {detail.session.targetLabel ? <span>{detail.session.targetLabel}</span> : null}
      </div>

      {/*
        The outcome sits below the overview on narrow screens. On wider
        screens it moves beside the overview and expands when the editor opens.
      */}
      <SessionStructureProvider>
        <div className="@container">
          <div className="group/session flex flex-col gap-6 @4xl:grid @4xl:grid-cols-[minmax(0,1fr)_320px] @4xl:grid-rows-[auto_1fr] @4xl:[grid-template-areas:'overview_side'_'rest_side'] @4xl:has-[[data-session-editing]]:grid-cols-[minmax(0,1fr)] @4xl:has-[[data-session-editing]]:grid-rows-none @4xl:has-[[data-session-editing]]:[grid-template-areas:'overview'_'side'_'rest']">
            {/* The outcome editor draws its own editable profile, so the read-only one steps aside. */}
            <div className="min-w-0 @4xl:[grid-area:overview] group-has-[[data-session-editing]]/session:hidden">{structure}</div>

            <div className={`min-w-0 space-y-4 @4xl:[grid-area:side] @4xl:self-start [@media(min-height:46rem)]:@4xl:sticky [@media(min-height:46rem)]:@4xl:top-6 @4xl:has-[[data-session-editing]]:static`}>
              {completion}
            </div>

            <div className="min-w-0 space-y-6 @4xl:[grid-area:rest]">
              {hasProfile ? <SessionBlockDetails model={profile} /> : null}
              {description}
            </div>
          </div>
        </div>
      </SessionStructureProvider>
    </PageShell>
  );
}
