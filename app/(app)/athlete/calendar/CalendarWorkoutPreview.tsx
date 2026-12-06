'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, X } from 'lucide-react';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog';
import { ComplianceMark } from '@/components/tempobuilder/ComplianceMark';
import { MetricPair } from '@/components/tempobuilder/MetricPair';
import { RiddenBlocksSummary } from '@/components/ride/RiddenBlocksSummary';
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
import { fromDayKey } from '@/lib/training-load';
import { SessionBlockList, SessionStructureProvider, SessionWorkoutProfileCard } from '../session/[sessionId]/SessionStructure';
import type { CalendarSession } from './AthleteCalendar';

type WorkoutPreview = NonNullable<Awaited<ReturnType<typeof athleteService.loadCalendarWorkoutPreview>>>;
type PreviewState =
  | { kind: 'loading' | 'unavailable' | 'error' }
  | { kind: 'ready'; workout: WorkoutPreview };

/** Home's week opens the same preview, so it needs only what the header shows. */
type PreviewSession = Pick<CalendarSession, 'id' | 'title' | 'sport' | 'timeLabel' | 'compliance'>;

export function CalendarWorkoutPreview({ session, day, href, trigger, onClose }: {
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
        const workout: WorkoutPreview = await response.json();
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
              <ComplianceMark state={session.compliance} showLabel />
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
              {workout.plan ? (
                <PreviewMetrics durationLabel="Planned time" loadLabel="Planned load" {...workout.plan} />
              ) : null}
              {workout.structure.blocks.length > 0 || workout.plan ? (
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
              {workout.result ? (
                <section className="space-y-2">
                  <h3 className={sectionHeadingClassName}>Your result</h3>
                  <PreviewMetrics durationLabel="Duration" loadLabel="Training load" {...workout.result} />
                  {workout.result.rideStructure ? <RiddenBlocksSummary structure={workout.result.rideStructure} compliancePct={workout.result.compliancePct} /> : null}
                </section>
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
              {activityOnly ? 'View activity' : 'Open workout'}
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
