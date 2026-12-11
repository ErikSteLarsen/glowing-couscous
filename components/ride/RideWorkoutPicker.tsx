'use client';

import { useEffect, useRef, useState } from 'react';
import { primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { formatDuration } from '@/lib/format-duration';
import { fetchRideWorkoutChoices, openRideWorkoutChoice } from '@/lib/ride/ride-workout-client';
import type { RideWorkout, RideWorkoutChoice } from '@/lib/ride/ride-workout-service';
import { plannedDayLabel, plannedDayPhrase } from '@/lib/planned-copy';
import { toDayKey } from '@/lib/training-load';

export type PickedWorkout = RideWorkout;

type Choices = { ok: true; choices: RideWorkoutChoice[] } | { ok: false; error: string };

/**
 * Picks a bike workout to start in the middle of a ride: planned ones first (today, the coming week, then missed
 * ones), then saved workouts. A saved workout that is also planned that week starts its planned session, and says so.
 * The ride keeps recording while it is open.
 */
export function RideWorkoutPicker({ ref, open, switching, onClose, onPick }: {
  ref: (node: HTMLDialogElement | null) => void;
  open: boolean;
  /** A workout is in progress: picking one ends it. */
  switching: boolean;
  onClose: () => void;
  onPick: (workout: PickedWorkout) => void;
}) {
  const [loaded, setLoaded] = useState<(Choices & { day: string }) | null>(null);
  const [opening, setOpening] = useState<{ key: string; error: string | null } | null>(null);
  // Bumped on close and unmount, so a workout that loads after the dialog was dismissed never starts.
  const generation = useRef(0);
  useEffect(() => () => { generation.current += 1; }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const day = toDayKey(new Date());
    void fetchRideWorkoutChoices(day).then((result) => { if (active) setLoaded({ ...result, day }); });
    return () => { active = false; };
  }, [open]);

  const close = () => {
    generation.current += 1;
    setLoaded(null);
    setOpening(null);
    onClose();
  };

  const pick = async (choice: RideWorkoutChoice) => {
    const key = `${choice.source}-${choice.id}`;
    const started = generation.current;
    setOpening({ key, error: null });
    const result = await openRideWorkoutChoice(choice, toDayKey(new Date()));
    if (started !== generation.current) return;
    if (!result.ok) {
      setOpening({ key, error: result.error });
      return;
    }
    setOpening(null);
    onPick(result.workout);
  };

  const planned = loaded?.ok ? loaded.choices.filter((choice) => choice.source === 'planned') : [];
  const saved = loaded?.ok ? loaded.choices.filter((choice) => choice.source === 'saved') : [];
  const group = (title: string, choices: RideWorkoutChoice[]) => choices.length ? (
    <section aria-label={title} className="mt-4">
      <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">{title}</h3>
      <ul className="mt-1 divide-y divide-[var(--border)]">
        {choices.map((choice) => {
          const key = `${choice.source}-${choice.id}`;
          const busy = opening?.key === key && opening.error === null;
          return (
            <li key={key} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-medium text-[var(--text)]">{choice.title}</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  {choice.source === 'planned' && choice.plannedDay && loaded ? <>{plannedDayLabel(loaded.day, choice.plannedDay)} · </> : null}
                  <span className="data">{formatDuration(choice.durationSec)}</span>
                </p>
                {choice.source === 'saved' && choice.plannedDay && loaded ? (
                  <p className="text-[12px] text-[var(--text-secondary)]">Starts the one {plannedDayPhrase(loaded.day, choice.plannedDay)}, so it counts there.</p>
                ) : null}
                {opening?.key === key && opening.error ? <p role="alert" className="mt-1 text-[12px] text-[var(--status-danger)]">{opening.error}</p> : null}
              </div>
              <button type="button" className={`${choice.source === 'planned' ? primaryButtonClassName : secondaryButtonClassName} shrink-0`} disabled={opening !== null && opening.error === null} onClick={() => void pick(choice)}>
                {busy ? 'Starting…' : 'Start'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ) : null;

  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-labelledby="ride-picker-title"
      aria-describedby="ride-picker-text"
      className="tempobuilder-alert-dialog max-h-[85dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-[var(--shadow-overlay)]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="ride-picker-title" className="text-base font-medium">{switching ? 'Switch workout' : 'Start a workout'}</h2>
        <button type="button" className={secondaryButtonClassName} onClick={(event) => event.currentTarget.closest('dialog')?.close()}>Close</button>
      </div>
      <p id="ride-picker-text" className="mt-2 text-sm text-[var(--text-secondary)]">{switching ? 'The workout you pick replaces this one and starts from its first block.' : 'It starts from its first block.'} Your ride keeps recording, and everything is saved as one activity.</p>
      <div role="status">
        {open && loaded === null ? <p className="mt-4 text-sm text-[var(--text-secondary)]">Loading your workouts…</p> : null}
        {loaded && !loaded.ok ? <p className="mt-4 text-sm text-[var(--status-danger)]">{loaded.error}</p> : null}
        {loaded?.ok && loaded.choices.length === 0 ? <p className="mt-4 text-sm text-[var(--text-secondary)]">No bike workouts planned this week or saved in My workouts.</p> : null}
      </div>
      {group('Planned', planned)}
      {group('My workouts', saved)}
    </dialog>
  );
}
