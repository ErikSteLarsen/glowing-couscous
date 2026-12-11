'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog';
import { ComplianceMark } from '@/components/tempobuilder/ComplianceMark';
import { MetricPair } from '@/components/tempobuilder/MetricPair';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { RideParts, RideStillPlanned } from '@/components/RideParts';
import { countedNoWorkout, describeRideTime } from '@/lib/activity-review';
import {
  iconButtonClassName,
  noticeBoxClassNames,
  overlayPanelClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  sectionHeadingClassName,
} from '@/components/ui';
import type { athleteService } from '@/lib/athlete-service';
import { formatDistance } from '@/lib/format-distance';
import { formatDurationExact } from '@/lib/format-duration';
import { formatSessionWhen } from '@/lib/session-display';
import { perceivedEffort } from '@/lib/perceived-effort';
import { formatTss } from '@/lib/session-load';
import { getSportLabel } from '@/lib/sport';
import { fromDayKey, type ComplianceState } from '@/lib/training-load';
import { SessionBlockList, SessionStructureProvider, SessionWorkoutProfileCard } from './SessionStructure';

type WorkoutPreviewData = NonNullable<Awaited<ReturnType<typeof athleteService.loadCalendarWorkoutPreview>>>;
type PreviewState =
  | { kind: 'loading' | 'unavailable' | 'error' }
  | { kind: 'ready'; workout: WorkoutPreviewData };

type PreviewSession = {
  id: number;
  title: string;
  sport: string;
  timeLabel: string | null;
  compliance: ComplianceState;
  recordedZone?: number | null;
};

export function WorkoutPreview({ session, day, href, trigger, onClose }: {
  session: PreviewSession;
  day: string;
  href: string;
  trigger: HTMLButtonElement;
  onClose: () => void;
}) {
  const [state, setState] = useState<PreviewState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/athlete/sessions/${session.id}/preview`, { signal: request.signal });
        if (request.signal.aborted) return;
        if (response.status === 404) {
          setState({ kind: 'unavailable' });
          return;
        }
        if (!response.ok) throw new Error('Workout preview request failed.');
        const workout: WorkoutPreviewData = await response.json();
        if (!request.signal.aborted) setState({ kind: 'ready', workout });
      } catch {
        if (!request.signal.aborted) setState({ kind: 'error' });
      }
    }
    void load();
    return () => request.abort();
  }, [session.id, attempt]);

  const workout = state.kind === 'ready' ? state.workout : null;
  const activityOnly = workout && !workout.plan && !workout.structure.blocks.length;
  const ride = workout?.result?.ride;
  const multipart = ride && (ride.workouts.length > 1 || ride.freeRideSec > 0);
  const rideTime = ride ? describeRideTime(ride) : null;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogBackdrop className="fixed inset-0 z-40 bg-[var(--overlay)] md:bg-[color-mix(in_srgb,var(--overlay)_52%,transparent)]" />
      <DialogContent
        initialFocus="content"
        finalFocus={() => trigger}
        className={`fixed inset-x-0 bottom-0 z-50 grid h-[calc(100dvh-3.5rem)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden rounded-t-2xl outline-none md:inset-[1rem_1rem_1rem_auto] md:h-auto md:w-[min(32rem,55vw)] md:rounded-2xl ${overlayPanelClassName}`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-5 md:px-6">
          <div className="min-w-0 space-y-2">
            <DialogTitle className="break-words text-[1.75rem] font-medium leading-tight tracking-[-0.02em]">
              {session.title}
            </DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--text-secondary)]">
              <span>{getSportLabel(session.sport)}</span>
              <span>{formatSessionWhen(fromDayKey(day), session.timeLabel)}</span>
              <ComplianceMark state={session.compliance} recordedZone={session.recordedZone} showLabel />
            </DialogDescription>
          </div>
          <DialogClose type="button" className={iconButtonClassName} aria-label="Close workout preview">
            <X aria-hidden="true" size={18} />
          </DialogClose>
        </header>

        <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-5 md:px-6">
          {workout ? (
            <div className="space-y-5">
              {workout.summary ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">{workout.summary}</p> : null}
              {workout.result ? (
                <section className="space-y-2">
                  <h3 className={sectionHeadingClassName}>{workout.result.rideTitle ?? 'Your result'}</h3>
                  <PreviewMetrics durationLabel="Duration" loadLabel="Training load" {...workout.result} />
                  {rideTime ? <p className="text-[13px] text-[var(--text-secondary)]">{rideTime}</p> : null}
                  {workout.result.trace ? (
                    <ActivityCardTrace trace={workout.result.trace} bands={workout.result.rideBands} ftpWatts={workout.ftpWatts} label={workout.result.rideTitle ?? session.title} />
                  ) : null}
                  {ride ? <RideParts ride={ride} /> : null}
                  {ride && countedNoWorkout(ride) ? <RideStillPlanned ride={ride} /> : null}
                </section>
              ) : null}
              {!multipart && workout.plan ? (
                <PreviewMetrics durationLabel="Planned time" loadLabel="Planned load" {...workout.plan} />
              ) : null}
              {!multipart && (workout.structure.blocks.length > 0 || workout.plan) ? (
                <SessionStructureProvider>
                  <SessionWorkoutProfileCard
                    compact
                    model={workout.structure}
                    ftpWatts={workout.ftpWatts}
                    title={session.title}
                    header={<h3 className={sectionHeadingClassName}>Workout profile</h3>}
                  />
                  <SessionBlockList model={workout.structure} />
                </SessionStructureProvider>
              ) : null}
            </div>
          ) : state.kind === 'loading' ? (
            <div role="status" className="space-y-4">
              <p className="text-sm text-[var(--text-secondary)]">Loading workout preview…</p>
              <div aria-hidden="true" className="h-36 rounded-lg bg-[var(--raised)] motion-safe:animate-pulse" />
            </div>
          ) : state.kind === 'unavailable' ? (
            <p role="status" className={noticeBoxClassNames.info}>This workout is no longer available.</p>
          ) : (
            <div className="space-y-3">
              <p role="alert" className={noticeBoxClassNames.danger}>Couldn’t load this workout preview.</p>
              <button type="button" className={secondaryButtonClassName} onClick={() => {
                setState({ kind: 'loading' });
                setAttempt((current) => current + 1);
              }}>Try again</button>
            </div>
          )}
        </div>

        {state.kind !== 'unavailable' ? (
          <footer className="border-t border-[var(--border)] px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6">
            <Link href={href} prefetch={false} className={`w-full min-h-11 ${primaryButtonClassName}`}>
              {/* One label for anything done, a Free ride or a ridden workout alike. */}
              {workout?.result || activityOnly ? 'Open activity' : 'Open workout'}
              <ArrowRight aria-hidden="true" size={17} />
            </Link>
          </footer>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PreviewMetrics({ durationLabel, loadLabel, durationSec, tss, distanceMeters, rpe }: {
  durationLabel: string;
  loadLabel: string;
  durationSec: number;
  tss: number | null;
  distanceMeters?: number | null;
  rpe?: number | null;
}) {
  const metrics = [
    { label: durationLabel, value: formatDurationExact(durationSec) },
    ...(perceivedEffort(rpe) ? [{ label: 'How hard it felt', value: `RPE ${rpe}` }] : []),
    { label: loadLabel, value: formatTss(tss) },
    ...(distanceMeters == null ? [] : [{ label: 'Distance', value: formatDistance(distanceMeters) }]),
  ];
  return (
    <dl className="flex flex-wrap gap-x-7 gap-y-2 rounded-lg bg-[var(--raised)] px-3.5 py-3">
      {metrics.map(({ label, value }) => <MetricPair key={label} label={label} value={value} />)}
    </dl>
  );
}
