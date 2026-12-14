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
import { SessionHeaderActions } from './SessionActions';
import { accountService } from '@/lib/account-service';
import { formatSessionWhen } from '@/lib/session-display';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { RideParts } from '@/components/RideParts';
import { RecordedActivityReview } from '@/components/RecordedActivityReview';
import { buildWorkoutProfile } from '@/lib/workout-profile';
import { SessionBlockDetails, SessionStructureProvider, SessionWorkoutProfileCard } from '@/components/SessionStructure';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { isStartedWorkout } from '@/lib/started-workout';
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
  const returnTarget = resolveBackTarget({ route: 'session', from });
  const { id, workoutTitle: title, sport, status, durationSec, hasSteps } = detail.session;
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
  const primary = !totalsOnly && !isCompleted && status !== 'skipped' ? (
    <WorkoutStartChooser
      workout={{ title, sport, status, durationSec, hasSteps }}
      source={{ kind: 'session', id, from: sessionOrigin }}
    />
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

  const resultNote = isCompleted && detail.session.notes ? (
    <Surface className="space-y-2">
      <h2 className={sectionHeadingClassName}>Result note</h2>
      <p className="whitespace-pre-wrap text-sm text-[var(--text-secondary)]">{detail.session.notes}</p>
    </Surface>
  ) : null;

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
          <StatusBadge status={status} />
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
          durationSec={recordedSec}
          ftpWatts={ftpWatts}
          execution={detail.session.rideExecution}
          overview={ride}
          focusId={focusId}
          tss={formatTss(detail.session.wholeRideTss)}
          side={resultNote || rideParts ? <>{resultNote}{rideParts}</> : null}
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
        <StatusBadge status={status} />

        <MetricText>{formatDuration(detail.session.activityDurationSec ?? detail.session.durationSec)}</MetricText>
        <MetricText>{formatTss(shownTss)}</MetricText>
        {detail.session.metricsSource === 'manual-planned' ? <span className="text-[12px]">Estimated</span> : null}
        {detail.session.targetLabel ? <span>{detail.session.targetLabel}</span> : null}
      </div>

      <SessionStructureProvider>
        {structure}
        {resultNote}
        {hasProfile ? <SessionBlockDetails model={profile} /> : null}
        {description}
      </SessionStructureProvider>
    </PageShell>
  );
}
