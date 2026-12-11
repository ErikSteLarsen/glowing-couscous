'use client';

import { SegmentedControl, SegmentedControlItem } from '@ui-sdk/react/segmented-control';

import { useEffect, useRef, useState } from 'react';

import { deriveSessionEditorMetrics, type SessionEditorDraft } from '@/lib/session-editor';
import { getSportLabel } from '@/lib/sport';
import { formatDuration } from '@/lib/format-duration';
import { MetricText } from '@/components/tempobuilder/MetricText';
import { RiddenBlocksSummary } from '@/components/ride/RiddenBlocksSummary';
import { WorkoutProfile } from '@/components/WorkoutProfile';
import { buildWorkoutProfile, stepTitle } from '@/lib/workout-profile';
import type { ComparisonTotals } from '@/lib/session-comparison-service';
import { formatPlannedDay } from '@/lib/activity-review';
import {
  compactSecondaryButtonClassName,
  getSegmentedChoiceClassName,
} from '@/components/ui';

type ComparisonData = {
  baseline: SessionEditorDraft | null;
  actual: SessionEditorDraft | null;
  ftpWatts?: number | null;
  totals?: ComparisonTotals;
};

export function SessionComparisonDialog({
  sessionId,
  label = 'Compare plan and result',
}: {
  sessionId: number;
  label?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [data, setData] = useState<ComparisonData | null>(null);
  const [selectedVersion, setSelectedVersion] = useState<'baseline' | 'actual'>('actual');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const triggerButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch(`/api/athlete/sessions/${sessionId}/comparison`)
      .then(async (response) => {
        const payload = (await response.json().catch(() => ({}))) as ComparisonData & { error?: string };
        if (!response.ok) throw new Error(payload.error ?? 'Could not load the comparison. Try again.');
        return payload;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        setSelectedVersion(payload.actual ? 'actual' : 'baseline');
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load the comparison. Try again.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    const triggerButton = triggerButtonRef.current;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      if (dialog.open) dialog.close();
      triggerButton?.focus();
    };
  }, [isOpen]);

  const closeDialog = () => dialogRef.current?.close();

  // Recorded totals stand in for a result that has no blocks, so "Only the plan is available" would be wrong.
  const onlyOneVersionNote = data?.actual
    ? 'Only the result is available.'
    : data?.totals?.recorded ? null : 'Only the plan is available.';

  const selectedDraft = data
    ? selectedVersion === 'actual'
      ? data.actual ?? data.baseline
      : data.baseline ?? data.actual
    : null;

  return (
    <>
      <button
        ref={triggerButtonRef}
        type="button"
        className={compactSecondaryButtonClassName}
        onClick={() => {
          setError('');
          setIsLoading(true);
          setData(null);
          setIsOpen(true);
        }}
      >
        {label}
      </button>
      {isOpen ? (
        <dialog
          ref={dialogRef}
          className="fixed inset-0 z-50 m-auto max-h-[calc(100dvh-2rem)] w-[min(48rem,calc(100%-2rem))] overflow-y-auto rounded-[5px] border border-[var(--border)] bg-[var(--surface)] p-0 text-[var(--text)] shadow-[var(--shadow-overlay)] backdrop:bg-black/30"
          aria-labelledby={`comparison-title-${sessionId}`}
          aria-busy={isLoading}
          onCancel={(event) => {
            event.preventDefault();
            closeDialog();
          }}
          onClose={() => setIsOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeDialog();
          }}
        >
          <div
            className="p-5 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">Compare</p>
                <h2 id={`comparison-title-${sessionId}`} className="mt-2 text-xl font-semibold text-[var(--text)]">
                  Plan and result
                </h2>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                className={`${compactSecondaryButtonClassName} shrink-0`}
                onClick={closeDialog}
                aria-label="Close comparison"
              >
                Close
              </button>
            </div>

            {isLoading ? <p role="status" className="mt-6 text-sm text-[var(--text-secondary)]">Loading comparison…</p> : null}
            {error ? <p role="alert" className="mt-6 text-sm text-[var(--status-danger)]">{error}</p> : null}
            {!isLoading && !error && !selectedDraft ? (
              <p className="mt-6 text-sm text-[var(--text-secondary)]">There’s no plan or result to compare for this workout.</p>
            ) : null}

            {!isLoading && !error && selectedDraft ? (
              <div className="mt-6 space-y-5">
                {data?.baseline && data.actual ? (
                  <SegmentedControl value={selectedVersion} onValueChange={(value) => { if (value === 'baseline' || value === 'actual') setSelectedVersion(value); }} className="flex gap-2 rounded-[3px] bg-[var(--field-surface)] p-1" aria-label="Show plan or result">
                    <SegmentedControlItem
                      value="baseline"
                      className={getSegmentedChoiceClassName(selectedVersion === 'baseline', 'compact')}
                    >
                      Plan
                    </SegmentedControlItem>
                    <SegmentedControlItem
                      value="actual"
                      className={getSegmentedChoiceClassName(selectedVersion === 'actual', 'compact')}
                    >
                      Result
                    </SegmentedControlItem>
                  </SegmentedControl>
                ) : onlyOneVersionNote ? (
                  <p className="text-[13px] text-[var(--text-secondary)]">{onlyOneVersionNote}</p>
                ) : null}
                {data?.totals?.ride ? <RideTotals ride={data.totals.ride} />
                  : data?.totals?.planned && data.totals.recorded ? <TotalsComparison totals={data.totals} /> : null}
                {data?.totals?.recorded?.rideStructure ? (
                  <RiddenBlocksSummary structure={data.totals.recorded.rideStructure} />
                ) : null}
                {data?.totals?.ride && data.totals.ride.workouts.length > 1 ? (
                  data.totals.ride.workouts.map((workout) => workout.baseline ? (
                    <section key={workout.sessionId} aria-label={`${workout.title} plan`} className="border-t border-[var(--border)] pt-5">
                      <SnapshotView draft={workout.baseline} ftpWatts={data.ftpWatts} plannedOn={workout.plannedOn} />
                    </section>
                  ) : null)
                ) : <SnapshotView draft={selectedDraft} ftpWatts={data?.ftpWatts} />}
              </div>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </>
  );
}

/** Planned against recorded totals, for a recorded activity that has samples but no blocks of its own. */
function TotalsComparison({ totals }: { totals: ComparisonTotals }) {
  const rows = [
    { label: 'Planned', durationSec: totals.planned?.durationSec ?? null, tss: totals.planned?.tss ?? null },
    { label: 'Recorded', durationSec: totals.recorded?.durationSec ?? null, tss: totals.recorded?.tss ?? null },
  ];
  return (
    <table className="w-full text-left text-[13px]">
      <caption className="sr-only">Planned and recorded totals</caption>
      <thead className="text-[11px] font-medium text-[var(--text-muted)]">
        <tr><th scope="col" className="py-1 font-medium"><span className="sr-only">Version</span></th><th scope="col" className="py-1 font-medium">Time</th><th scope="col" className="py-1 font-medium">TSS</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-t border-[var(--border)]">
            <th scope="row" className="py-2 font-medium text-[var(--text)]">{row.label}</th>
            <td className="data py-2 text-[var(--text-secondary)]">{row.durationSec === null ? '—' : formatDuration(row.durationSec)}</td>
            <td className="data py-2 text-[var(--text-secondary)]">{row.tss ?? '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Each counted workout of the ride against what was ridden for it, then the whole ride against their summed plans. */
function RideTotals({ ride }: { ride: NonNullable<ComparisonTotals['ride']> }) {
  const cell = 'data py-2 pl-3 text-right text-[var(--text-secondary)]';
  return (
    <table className="w-full text-left text-[13px]">
      <caption className="sr-only">Planned and ridden time and load for each workout in this ride</caption>
      <thead className="text-[11px] font-medium text-[var(--text-muted)]">
        <tr>
          <th scope="col" className="py-1 font-medium">Workout</th>
          <th scope="col" className="py-1 pl-3 text-right font-medium">Planned</th>
          <th scope="col" className="py-1 pl-3 text-right font-medium">Ridden</th>
        </tr>
      </thead>
      <tbody>
        {ride.workouts.map((workout) => (
          <tr key={workout.sessionId} className="border-t border-[var(--border)]">
            <th scope="row" className="py-2 font-medium text-[var(--text)]">
              {workout.title}
              <span className="block text-xs font-normal text-[var(--text-muted)]">
                {[workout.compliancePct === null ? null : `${workout.compliancePct}% done`, workout.plannedOn ? `planned ${formatPlannedDay(workout.plannedOn)}` : null].filter(Boolean).join(' · ')}
              </span>
            </th>
            <td className={cell}>{workout.planned ? totalsText(workout.planned.durationSec, workout.planned.tss) : '—'}</td>
            <td className={cell}>{totalsText(workout.recorded.durationSec, workout.recorded.tss)}</td>
          </tr>
        ))}
        {ride.freeRideSec > 0 ? (
          <tr className="border-t border-[var(--border)]">
            <th scope="row" className="py-2 font-medium text-[var(--text)]">Free ride</th>
            <td className={cell}>—</td>
            <td className={cell}>{formatDuration(ride.freeRideSec)}</td>
          </tr>
        ) : null}
        <tr className="border-t-2 border-[var(--border-strong)]">
          <th scope="row" className="py-2 font-semibold text-[var(--text)]">Whole ride</th>
          <td className={`${cell} text-[var(--text)]`}>{totalsText(ride.planned.durationSec, ride.planned.tss)}</td>
          <td className={`${cell} text-[var(--text)]`}>{totalsText(ride.recorded.durationSec, ride.recorded.tss)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function totalsText(durationSec: number, tss: number | null) {
  return `${formatDuration(durationSec)}\u00A0· ${tss === null ? 'No TSS' : `${tss}\u00A0TSS`}`;
}

/** "Warm-up", "Tempo", "3 × Threshold": the block names the rest of the app uses. */
function blockName(block: SessionEditorDraft['blocks'][number]) {
  const name = stepTitle(block);
  return block.reps && block.reps > 1 ? `${block.reps}\u00A0× ${name}` : name;
}

function SnapshotView({ draft, ftpWatts, plannedOn = null }: { draft: SessionEditorDraft; ftpWatts?: number | null; plannedOn?: string | null }) {
  const metrics = deriveSessionEditorMetrics(draft, ftpWatts);
  const day = plannedOn ?? draft.scheduledDate;
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-semibold text-[var(--text)]">{draft.title}</p>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          {getSportLabel(draft.sport)}{day ? `\u00A0– ${plannedOn ? 'planned ' : ''}${formatPlannedDay(day.slice(0, 10))}` : ''}
        </p>
        {draft.summary ? <p className="mt-3 text-sm leading-[1.5] text-[var(--text-secondary)]">{draft.summary}</p> : null}
      </div>
      <div className="flex flex-wrap gap-4 text-[13px] text-[var(--text-secondary)]">
        <MetricText>{formatDuration(metrics.durationSec)}</MetricText>
        <MetricText>{metrics.tss}&nbsp;TSS</MetricText>
        {draft.rpe !== null ? <MetricText>RPE {draft.rpe}</MetricText> : null}
      </div>
      <WorkoutProfile
        model={buildWorkoutProfile(draft.blocks.map((block) => ({ ...block, id: block.clientId })), { sport: draft.sport, ftpWatts })}
        ftpWatts={ftpWatts ?? null}
        label={`${draft.title} workout profile`}
      />
      {draft.athleteNotes ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <p className="rounded-[3px] bg-[var(--brand-tint)] px-3 py-2 text-sm text-[var(--text)]"><strong>Athlete note:</strong> {draft.athleteNotes}</p>
        </div>
      ) : null}
      <div className="space-y-2">
        {draft.blocks.map((block) => (
          <div key={block.clientId} className={`rounded-[3px] border border-[var(--border)] bg-[var(--field-surface)] p-3 ${block.skipped ? 'opacity-60' : ''}`}>
            <div className="flex items-center justify-between gap-3 text-sm text-[var(--text)]">
              <span className="font-semibold">{blockName(block)}{block.skipped ? ' – skipped' : ''}</span>
              <span>{formatDuration(block.durationSec)}</span>
            </div>
            {block.note ? <p className="mt-1 text-xs text-[var(--text-secondary)]">{block.note}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
