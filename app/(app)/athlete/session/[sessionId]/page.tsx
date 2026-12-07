import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { EmptyState, PageShell, Surface, TopBar, sectionHeadingClassName } from '@/components/ui';
import { MetricText } from '@/components/tempobuilder/MetricText';
import { StatusBadge } from '@/components/tempobuilder/StatusBadge';
import { RiddenBlocksSummary } from '@/components/ride/RiddenBlocksSummary';
import { getCurrentUser } from '@/lib/auth-session';
import { athleteService } from '@/lib/athlete-service';
import { formatDuration, formatDurationExact } from '@/lib/format-duration';
import { formatTss } from '@/lib/session-load';
import { formatDistance } from '@/lib/format-distance';
import { formatActivityDateTime } from '@/lib/tcx-time';
import { parseBackOrigin, resolveBackTarget, resolveStartedBackTarget } from '@/lib/app-navigation';
import { SessionDetailClient } from './SessionDetailClient';
import { isRecordedOutcome } from '@/lib/athlete-completion-service';
import { LogCompletionLink, SessionAdjustProvider, SessionHeaderActions } from './SessionActions';
import { ManualActivityCorrectionForm, type ManualActivityCorrectionDraft } from './ManualActivityCorrectionForm';
import { accountService } from '@/lib/account-service';
import { formatSessionWhen } from '@/lib/session-display';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { toDayKey } from '@/lib/training-load';
import { todayInZone } from '@/lib/user-time';
import { ImportedActivityMeasurements } from '@/components/ImportedActivityMeasurements';
import { buildWorkoutProfile } from '@/lib/workout-profile';
import { SessionBlockDetails, SessionStructureProvider, SessionWorkoutProfileCard } from '@/components/SessionStructure';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { backToLibrarySport } from '@/lib/athlete-workouts-navigation';
import { isStartedWorkout } from '@/lib/started-workout';
import { canStartWorkout } from '@/lib/workout-start';
import { stravaPostService } from '@/lib/strava-post-service';
import { StravaPostAction, StravaPostedNote } from '@/components/StravaPostAction';

/** Outcomes owned by a manual log or a file import; their data is not edited through the session completion form. */
const IMPORTED_OR_LOGGED_SOURCES = ['manual-unplanned', 'manual-paired', 'tcx-import', 'fit-import', 'gpx-import'];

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
  searchParams: Promise<{ from?: string; calendar?: string; post?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { sessionId } = await params;
  const { from, calendar, post } = await searchParams;
  const timeZone = await getRequestTimeZone();
  const [loaded, account] = await Promise.all([loadOwnSession(user.id, sessionId), accountService.getAccount(user.id)]);
  if (!loaded) notFound();
  if (loaded.detail === null) {
    const { id, title, sport, status, durationSec, hasSteps } = loaded.started.session;
    return (
      <PageShell size="wide">
        <TopBar back={resolveStartedBackTarget(from)} title={title} />
        <UnsavedRidesNotice userId={user.id} />
        <EmptyState
          title="Not in your Calendar"
          description="You started this workout but haven’t saved a result. It’s added to your Calendar when you finish and save it."
          action={<WorkoutStartChooser workout={{ title, sport, status, durationSec, hasSteps }} source={{ kind: 'session', id, from: parseBackOrigin('session', from), calendar }} />}
        />
      </PageShell>
    );
  }
  const { detail } = loaded;

  const stravaPost = detail.session.activityId === null ? null : await stravaPostService.loadForUser(user.id, detail.session.activityId);
  const sessionOrigin = parseBackOrigin('session', from);
  const returnTarget = backToLibrarySport(resolveBackTarget({ route: 'session', from, calendar }), detail.session.sport);
  const displayStatus = detail.session.isOverdue ? 'missed' : detail.session.status;
  const { id, title, sport, status, durationSec, hasSteps } = detail.session;
  const isSkipped = status === 'skipped';
  // Imported activities with no matched workout show their recorded data instead of a plan.
  const importedWithoutWorkout = detail.session.importedActivityId !== null && detail.session.blocks.length === 0;
  const unplanned = isStartedWorkout(detail.session);
  // Done: the load it recorded (or No TSS). A started workout without a saved result has none yet.
  const shownTss = unplanned && detail.session.activityDurationSec === null ? null : detail.session.tss;
  // The overview describes the plan, so a planned workout shows the plan's load there.
  const overviewTss = importedWithoutWorkout || unplanned ? shownTss : detail.session.plannedTss;
  const scoreDurationSec = importedWithoutWorkout
    ? detail.session.recordedDurationSec ?? detail.session.durationSec
    : detail.session.durationSec;
  const manualCorrectionDraft: ManualActivityCorrectionDraft | null = detail.session.metricsSource === 'manual-unplanned'
    ? {
        kind: 'manual-unplanned',
        title: detail.session.title,
        sport: detail.session.sport,
        completedOn: detail.session.activityCompletedAt?.toISOString().slice(0, 10) ?? detail.session.date.toISOString().slice(0, 10),
        durationMinutes: String(Math.round((detail.session.activityDurationSec ?? 0) / 60)),
        distanceKm: detail.session.activityDistanceMeters === null ? '' : (detail.session.activityDistanceMeters / 1000).toFixed(3),
        rpe: detail.session.activityRpe === null ? '' : String(detail.session.activityRpe),
        notes: detail.session.activityNotes ?? '',
      }
    : detail.session.metricsSource === 'manual-paired'
      ? {
          kind: 'manual-paired',
          plannedTitle: detail.session.title,
          plannedDate: detail.session.date.toISOString().slice(0, 10),
          durationMinutes: String(Math.round((detail.session.activityDurationSec ?? 0) / 60)),
          distanceKm: detail.session.activityDistanceMeters === null ? '' : (detail.session.activityDistanceMeters / 1000).toFixed(3),
          rpe: detail.session.activityRpe === null ? '' : String(detail.session.activityRpe),
          notes: detail.session.activityNotes ?? '',
        }
      : null;

  const overviewHeader = (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
      <div>
        <h2 className={sectionHeadingClassName}>{importedWithoutWorkout ? 'Activity overview' : 'Workout overview'}</h2>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          {importedWithoutWorkout
            ? 'Imported activity, not matched to a planned workout'
            : unplanned ? 'The blocks of the workout you did. It wasn’t planned.' : 'The blocks of your planned workout.'}
        </p>
      </div>
      <div className={importedWithoutWorkout
        ? 'grid w-full grid-cols-2 divide-x divide-[var(--border)] border-y border-[var(--border)] sm:w-auto sm:min-w-[20rem]'
        : 'flex flex-wrap gap-x-6 gap-y-2'}
      >
        <div className={importedWithoutWorkout ? 'py-3 pr-4 sm:pr-6' : ''}>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">{importedWithoutWorkout ? 'Duration' : unplanned ? 'Workout length' : 'Planned time'}</p>
          <p className="metric-text mt-1 text-[20px] font-semibold text-[var(--text)]">{formatDurationExact(scoreDurationSec)}</p>
        </div>
        <div className={importedWithoutWorkout ? 'py-3 pl-4 sm:pl-6' : ''}>
          <p className="text-[11px] font-medium text-[var(--text-muted)]">{importedWithoutWorkout || unplanned ? 'Training load' : 'Planned load'}</p>
          <p className="metric-text mt-1 text-[20px] font-semibold text-[var(--text)]">{formatTss(overviewTss)}</p>
        </div>
      </div>
    </div>
  );

  const isImportOrLogged = IMPORTED_OR_LOGGED_SOURCES.includes(detail.session.metricsSource ?? '');
  const isCompleted = status === 'completed';
  const startable = canStartWorkout({ sport, status, hasSteps });
  const logCompletion = !importedWithoutWorkout && !isImportOrLogged && !isCompleted && !isSkipped;
  const primary = logCompletion ? (
    <>
      <WorkoutStartChooser
        workout={{ title, sport, status, durationSec, hasSteps }}
        source={{ kind: 'session', id, from: sessionOrigin, calendar }}
      />
      <LogCompletionLink tone={startable ? 'secondary' : 'primary'} />
    </>
  ) : stravaPost?.posted ? (
    <StravaPostedNote url={stravaPost.posted.url} />
  ) : stravaPost?.availability === 'ready' ? (
    <StravaPostAction
      activityId={stravaPost.activityId}
      initial={stravaPost}
      returnPath={`/athlete/session/${id}?post=strava`}
      autoOpen={post === 'strava'}
    />
  ) : null;

  const recordedOutcome = isImportOrLogged ? (
    <Surface id="session-outcome" className="scroll-mt-20 space-y-3 md:scroll-mt-6">
      <h2 className={sectionHeadingClassName}>Your result</h2>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--text-secondary)]">
        <span>Duration <MetricText>{formatDuration(detail.session.activityDurationSec ?? 0)}</MetricText></span>
        {detail.session.activityDistanceMeters === null ? null : <span>Distance <MetricText>{formatDistance(detail.session.activityDistanceMeters)}</MetricText></span>}
        <span>RPE <MetricText>{detail.session.activityRpe === null ? 'Not recorded' : detail.session.activityRpe}</MetricText></span>
        <span>Training load <MetricText>{detail.session.activityTss === null ? 'No data' : `${detail.session.activityTss}\u00A0TSS`}</MetricText></span>
      </div>
      {['tcx-import', 'fit-import', 'gpx-import'].includes(detail.session.metricsSource ?? '')
        && detail.session.activityStartedAt
        && detail.session.activityCompletedAt
        && detail.session.activityTimezoneOffsetMinutes !== null ? (
          <div className="space-y-1 text-sm text-[var(--text-secondary)]">
            <p>Recorded start <MetricText>{formatActivityDateTime(detail.session.activityStartedAt, detail.session.activityTimezoneOffsetMinutes)}</MetricText></p>
            <p>{detail.session.metricsSource === 'tcx-import' ? 'Estimated finish' : 'Recorded finish'} <MetricText>{formatActivityDateTime(detail.session.activityCompletedAt, detail.session.activityTimezoneOffsetMinutes)}</MetricText></p>
            <p className="text-xs text-[var(--text-muted)]">{detail.session.metricsSource === 'fit-import' ? 'Times use the time zone saved in the FIT file.' : detail.session.metricsSource === 'gpx-import' ? 'Times and time zone come from the GPX file.' : 'Finish time is worked out from the start time and duration.'}</p>
          </div>
        ) : null}
      {detail.session.metricsSource === 'gpx-import' && detail.session.activityDistanceMeters !== null ? <p className="text-xs text-[var(--text-muted)]">Distance comes from the GPS track. TempoBuilder doesn’t keep your route.</p> : null}
      {detail.session.activityNotes ? <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--text-secondary)]">{detail.session.activityNotes}</p> : <p className="text-sm text-[var(--text-muted)]">No notes.</p>}
      {['manual-paired', 'tcx-import', 'fit-import', 'gpx-import'].includes(detail.session.metricsSource ?? '') && detail.session.plannedDurationSec > 0 ? (
        <div className="border-t border-[var(--border)] pt-3 text-sm text-[var(--text-secondary)]">
          <h3 className="font-medium text-[var(--text)]">Time: plan and result</h3>
          <p className="mt-1">Done {formatDuration(detail.session.activityDurationSec ?? 0)}, planned {formatDuration(detail.session.plannedDurationSec)}</p>
        </div>
      ) : null}
      <p className="text-xs text-[var(--text-muted)]">{detail.session.metricsSource === 'fit-import' ? 'Imported FIT activity' : detail.session.metricsSource === 'gpx-import' ? 'Imported GPX activity' : detail.session.metricsSource === 'tcx-import' ? 'Imported TCX activity' : detail.session.metricsSource === 'manual-paired' ? 'Logged by hand' : 'Logged activity'}{detail.session.plannedDurationSec > 0 ? ', compared with the planned time' : ', no plan to compare with'}</p>
      {manualCorrectionDraft && detail.session.activityId !== null && detail.session.activityUpdatedAt ? (
        <ManualActivityCorrectionForm
          activityId={detail.session.activityId}
          initialUpdatedAt={detail.session.activityUpdatedAt.toISOString()}
          initialDraft={manualCorrectionDraft}
        />
      ) : null}
    </Surface>
  ) : null;

  const recordedActivity = detail.session.importedActivityId ? (
    <Surface id="recorded-activity" className="space-y-4">
      <div>
        <h2 className={sectionHeadingClassName}>{importedWithoutWorkout ? 'Activity data' : 'Recorded data'}</h2>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          {importedWithoutWorkout
            ? 'Charts of the data recorded in this activity.'
            : unplanned ? 'What you recorded.' : 'Compare what you recorded with the planned workout.'}
        </p>
      </div>
      <ImportedActivityMeasurements
        key={detail.session.importedActivityId}
        activityId={detail.session.importedActivityId}
        durationSec={detail.session.recordedDurationSec ?? detail.session.durationSec}
        sport={detail.session.sport}
      />
    </Surface>
  ) : null;

  const completion = importedWithoutWorkout ? (
    detail.session.notes.trim() ? (
      <Surface id="session-outcome" className="scroll-mt-20 space-y-3 md:scroll-mt-6">
        <h2 className={sectionHeadingClassName}>Activity notes</h2>
        <p className="border-t border-[var(--border)] pt-4 whitespace-pre-wrap break-words text-[13px] leading-[1.55] text-[var(--text)]">{detail.session.notes.trim()}</p>
      </Surface>
    ) : null
  ) : isImportOrLogged ? null : <SessionDetailClient
    id="session-outcome"
    sessionId={detail.session.id}
    initialDone={detail.session.status === 'completed'}
    isSkipped={isSkipped}
    unplanned={unplanned}
    initialNotes={detail.session.notes}
    initialDraft={detail.session.editor}
    performanceProfile={account?.performanceProfile}
    compliancePct={detail.session.compliancePct}
    canCompare={detail.session.canCompare}
    canDeleteActivity={detail.session.deletableActivity !== null}
    isRecorded={detail.session.status === 'completed' && isRecordedOutcome(detail.session.metricsSource ? { metricsSource: detail.session.metricsSource } : null)}
  />;

  const ftpWatts = account?.performanceProfile.cycling.ftpWatts ?? null;
  const profile = buildWorkoutProfile(detail.session.blocks, { sport, profile: account?.performanceProfile ?? null, ftpWatts });
  const hasProfile = !importedWithoutWorkout && !(isImportOrLogged && detail.session.blocks.length === 0);
  const structure = isImportOrLogged && detail.session.blocks.length === 0 ? (
    <Surface className="space-y-3">
      <p className="text-sm text-[var(--text-muted)]">This activity only has totals, so there are no blocks to show.</p>
    </Surface>
  ) : importedWithoutWorkout ? (
    <Surface className="space-y-4">{overviewHeader}</Surface>
  ) : (
    <SessionWorkoutProfileCard model={profile} header={overviewHeader} ftpWatts={ftpWatts} title={title} />
  );

  // Recorded outcomes can hold a correction form; keep those in normal flow instead of pinning them.
  const pinSide = !isImportOrLogged && !importedWithoutWorkout;

  return (
    <PageShell size="wide" className="[overflow-wrap:anywhere]">
      <SessionAdjustProvider>
        <TopBar
          back={returnTarget}
          title={detail.session.title}
          actions={
            <SessionHeaderActions
              sessionId={id}
              title={title}
              primary={primary}
              shareable={!isImportOrLogged}
              canAdjust={logCompletion}
              move={detail.session.canReschedule ? { currentDay: toDayKey(detail.session.date), today: todayInZone(timeZone) } : null}
              statusAction={detail.session.statusAction}
              canDelete={detail.session.canDelete}
              returnHref={returnTarget.href}
              deleteActivity={detail.session.deletableActivity}
              downloadTcxHref={stravaPost?.hasSamples ? `/api/athlete/activities/${stravaPost.activityId}/tcx` : null}
            />
          }
        />

        <div className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-y border-[var(--border)] py-3 text-[13px] text-[var(--text-secondary)]">
          <span>{formatSessionWhen(detail.session.date, detail.session.timeLabel)}</span>
          <StatusBadge status={displayStatus} />
          {unplanned ? <span>Unplanned</span> : null}
          <MetricText>{formatDuration(detail.session.activityDurationSec ?? detail.session.durationSec)}</MetricText>
          <MetricText>{formatTss(shownTss)}</MetricText>
          {detail.session.metricsSource === 'manual-planned' ? <span className="text-[12px]">Estimated</span> : null}
          {detail.session.targetLabel ? <span>{detail.session.targetLabel}</span> : null}
        </div>

        {/*
          DOM order is the narrow-screen order: overview, logging or outcome, details,
          description, original workout. When the content area is wide enough the outcome column moves
          beside the overview; while the adjustment editor is open it spans the full width
          and replaces the overview.
        */}
        <SessionStructureProvider>
          <div className="@container">
            <div className="group/session flex flex-col gap-6 @4xl:grid @4xl:grid-cols-[minmax(0,1fr)_320px] @4xl:grid-rows-[auto_1fr] @4xl:[grid-template-areas:'overview_side'_'rest_side'] @4xl:has-[[data-session-editing]]:grid-cols-[minmax(0,1fr)] @4xl:has-[[data-session-editing]]:grid-rows-none @4xl:has-[[data-session-editing]]:[grid-template-areas:'overview'_'side'_'rest']">
              {/* The adjustment editor draws its own editable profile, so the read-only one steps aside. */}
              <div className="min-w-0 @4xl:[grid-area:overview] group-has-[[data-session-editing]]/session:hidden">{structure}</div>

              <div className={`min-w-0 space-y-4 @4xl:[grid-area:side] @4xl:self-start ${pinSide ? '[@media(min-height:46rem)]:@4xl:sticky [@media(min-height:46rem)]:@4xl:top-6 @4xl:has-[[data-session-editing]]:static' : ''}`}>
                {recordedOutcome}
                {completion}
              </div>

              <div className="min-w-0 space-y-6 @4xl:[grid-area:rest]">
                {detail.session.rideStructure ? <RiddenBlocksSummary structure={detail.session.rideStructure} compliancePct={detail.session.compliancePct} /> : null}
                {hasProfile ? <SessionBlockDetails model={profile} /> : null}
                {recordedActivity}
                {detail.session.summary ? (
                  <section aria-labelledby="session-description" className="space-y-2">
                    <h2 id="session-description" className={sectionHeadingClassName}>Description</h2>
                    <p className="max-w-[68ch] whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">{detail.session.summary}</p>
                  </section>
                ) : null}
              </div>
            </div>
          </div>
        </SessionStructureProvider>
      </SessionAdjustProvider>
    </PageShell>
  );
}
