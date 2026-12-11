'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { WorkoutPreview } from '@/components/WorkoutPreview';
import { ghostButtonClassName } from '@/components/ui';
import { perceivedEffort } from '@/lib/perceived-effort';
import type { ComplianceState } from '@/lib/training-load';

export type HomeWeekWorkout = {
  id: number;
  title: string;
  sport: string;
  timeLabel: string | null;
  compliance: ComplianceState;
  recordedZone?: number | null;
  rideTimeDetail?: string | null;
  /** The athlete's own 1–10 rating, once done. */
  rpe: number | null;
};

export type HomeWeekDay = {
  isoDate: string;
  label: string;
  dateLabel: string;
  /** Full weekday name, e.g. "Thursday". */
  weekday: string;
  isToday: boolean;
  /** Present from today on. */
  addHref: string | null;
  workouts: HomeWeekWorkout[];
};

type WorkoutState = 'done' | 'planned' | 'missed' | 'skipped';

function workoutState(workout: HomeWeekWorkout): WorkoutState {
  if (workout.compliance === 'planned' || workout.compliance === 'missed' || workout.compliance === 'skipped') return workout.compliance;
  return 'done';
}

const stateLabels: Record<Exclude<WorkoutState, 'done'>, string> = { planned: 'Planned', missed: 'Missed', skipped: 'Skipped' };

/** What the card says about the workout, written once for sight and once for screen readers. */
function describe(workout: HomeWeekWorkout) {
  const state = workoutState(workout);
  if (state !== 'done') return { state, effort: null, text: stateLabels[state], spoken: stateLabels[state].toLowerCase() };
  if (workout.recordedZone != null) return { state, effort: null, text: 'Recorded', spoken: 'recorded' };
  const effort = perceivedEffort(workout.rpe);
  return effort
    ? { state, effort, text: effort.label, spoken: `felt ${effort.label.toLowerCase()}, RPE ${workout.rpe}` }
    : { state, effort: null, text: 'Done', spoken: 'done' };
}

const cardStateClassNames: Record<WorkoutState, string> = {
  done: 'border-[var(--border)] bg-[var(--raised)] hover:border-[var(--border-strong)]',
  planned: 'border-dashed border-[var(--border-strong)] hover:border-[var(--field-border-hover)] hover:bg-[var(--raised)]',
  missed: 'border-[var(--status-missed-border)] bg-[var(--status-missed-tint)] hover:border-[var(--status-missed)]',
  skipped: 'border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--raised)]',
};

const statusTextClassNames: Record<WorkoutState, string> = {
  done: 'text-[var(--text-secondary)]',
  planned: 'text-[var(--text-muted)]',
  missed: 'font-medium text-[var(--status-missed)]',
  skipped: 'text-[var(--text-muted)]',
};

function EffortMeter({ step }: { step: number }) {
  return (
    <span aria-hidden="true" className="inline-flex gap-0.5">
      {[1, 2, 3, 4].map((index) => (
        <span key={index} className={`h-3 w-[5px] rounded-[1.5px] ${index <= step ? 'bg-[var(--text-secondary)]' : 'bg-[var(--border)]'}`} />
      ))}
    </span>
  );
}

function WorkoutCard({ workout, day, showTime, onOpen }: {
  workout: HomeWeekWorkout;
  day: HomeWeekDay;
  /** Set when another workout that day has the same title. */
  showTime: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
}) {
  const { state, effort, text, spoken } = describe(workout);
  const when = [day.weekday, day.dateLabel, workout.timeLabel].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={[`Preview ${workout.title}`, when, spoken, workout.rideTimeDetail].filter(Boolean).join(', ')}
      style={workout.recordedZone == null ? undefined : { boxShadow: `inset 3px 0 0 var(--color-zone-${workout.recordedZone})` }}
      onClick={(event) => onOpen(event.currentTarget)}
      className={`block w-full min-w-0 rounded-[10px] border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] max-md:min-h-11 max-md:px-3 max-md:py-2.5 ${cardStateClassNames[state]}`}
    >
      <span className="block break-words text-[13px] font-medium leading-[1.3] text-[var(--text)] md:text-xs">{workout.title}</span>
      <span className={`mt-1.5 flex items-center gap-1.5 text-xs ${statusTextClassNames[state]}`}>
        {effort ? <EffortMeter step={effort.step} /> : null}
        {text}
        {showTime && workout.timeLabel ? <span className="data text-[var(--text-muted)]">{'\u00A0– '}{workout.timeLabel}</span> : null}
      </span>
      {workout.rideTimeDetail ? <span className="mt-1 block text-xs text-[var(--text-muted)]">{workout.rideTimeDetail}</span> : null}
    </button>
  );
}

function chipLabel(day: HomeWeekDay): string {
  const today = day.isToday ? ', today' : '';
  const count = day.workouts.length;
  if (count === 0) return `${day.weekday} ${day.dateLabel}${today}, no workouts`;
  const byState = new Map<string, number>();
  for (const workout of day.workouts) {
    const label = workoutState(workout);
    byState.set(label, (byState.get(label) ?? 0) + 1);
  }
  const breakdown = [...byState].map(([label, n]) => `${n} ${label}`).join(', ');
  return `${day.weekday} ${day.dateLabel}${today}, ${count} ${count === 1 ? 'workout' : 'workouts'}: ${breakdown}`;
}

const chipDotClassNames: Record<WorkoutState, string> = {
  done: 'bg-[var(--text-secondary)]',
  planned: 'shadow-[inset_0_0_0_1.25px_var(--text-muted)]',
  missed: 'bg-[var(--status-missed)]',
  skipped: 'shadow-[inset_0_0_0_1.25px_var(--border-strong)]',
};

/**
 * Home's week. Each workout is a card that says what it is: how hard it felt
 * once done, or Planned, Missed or Skipped. A card opens the workout preview.
 * Phones show seven day chips and the selected day; wider screens show every day.
 */
export function HomeWeekDays({ days }: { days: HomeWeekDay[] }) {
  const [selected, setSelected] = useState(() => (days.find((day) => day.isToday) ?? days[0])?.isoDate);
  const [preview, setPreview] = useState<{ workout: HomeWeekWorkout; day: string; trigger: HTMLButtonElement } | null>(null);

  return (
    <div className="space-y-2.5">
      {/* Below 380px the row bleeds into the page gutter so seven chips stay 44px wide. */}
      <div className="grid grid-cols-7 gap-1 max-[379px]:-mx-5 max-[379px]:gap-0.5 md:hidden" role="group" aria-label="Choose a day">
        {days.map((day) => {
          const isSelected = day.isoDate === selected;
          return (
            <button
              key={day.isoDate}
              type="button"
              aria-pressed={isSelected}
              aria-controls={`home-day-panel-${day.isoDate}`}
              aria-label={chipLabel(day)}
              onClick={() => setSelected(day.isoDate)}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center rounded-[10px] border px-0 py-1.5 text-[11px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                isSelected
                  ? 'border-[var(--field-selected-border)] bg-[var(--brand-tint)] text-[var(--field-selected-text)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)]'
              } ${day.isToday ? 'shadow-[inset_0_-2px_0_var(--brand)]' : ''}`}
            >
              <span>{day.label}</span>
              <span className={`data text-[15px] font-medium leading-tight ${isSelected ? 'text-[var(--field-selected-text)]' : 'text-[var(--text)]'}`}>{day.dateLabel}</span>
              <span aria-hidden="true" className="mt-1 flex min-h-1.5 max-w-[33px] flex-wrap items-center justify-center gap-[3px]">
                {day.workouts.map((workout) => (
                  <span key={workout.id} className={`size-1.5 rounded-full ${chipDotClassNames[workoutState(workout)]}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {/* One ruled tile from md: the 1px gaps over the border colour draw the rules. */}
      <div className="md:grid md:grid-cols-4 md:gap-px md:overflow-hidden md:rounded-2xl md:border md:border-[var(--border)] md:bg-[var(--border)] xl:grid-cols-7">
        {days.map((day) => (
          <section
            key={day.isoDate}
            id={`home-day-panel-${day.isoDate}`}
            aria-labelledby={`home-day-${day.isoDate}`}
            className={`flex min-w-0 flex-col gap-2 p-3 max-md:rounded-2xl max-md:border max-md:border-[var(--border)] md:min-h-36 ${
              day.isToday ? 'home-week-day--today' : 'bg-[var(--surface)]'
            } ${day.isoDate === selected ? '' : 'max-md:hidden'}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 id={`home-day-${day.isoDate}`} className="text-xs text-[var(--text-muted)]">
                <span className="max-md:hidden">{day.label} </span>
                <span className="md:hidden">{day.weekday} </span>
                <span className="data text-sm font-medium text-[var(--text)]">{day.dateLabel}</span>
              </h3>
              {day.isToday ? <span className="text-[11px] font-medium text-[var(--brand)]">Today</span> : null}
            </div>
            {day.workouts.map((workout) => (
              <WorkoutCard
                key={workout.id}
                workout={workout}
                day={day}
                showTime={day.workouts.some((other) => other.id !== workout.id && other.title === workout.title)}
                onOpen={(trigger) => {
                  // Keep the card visible on phones too, so focus can return to it after a resize.
                  setSelected(day.isoDate);
                  setPreview({ workout, day: day.isoDate, trigger });
                }}
              />
            ))}
            {day.workouts.length === 0 ? <p className="text-[13px] text-[var(--text-muted)] md:sr-only">No workouts</p> : null}
            {day.addHref ? (
              <Link
                href={day.addHref}
                aria-label={`Add a workout on ${day.weekday} ${day.dateLabel}`}
                className={`${ghostButtonClassName('compact')} mt-auto -ml-1.5 self-start max-md:min-h-11`}
              >
                <Plus aria-hidden="true" size={14} strokeWidth={1.8} />
                Add
              </Link>
            ) : null}
          </section>
        ))}
        {/* Fills the last cell of the second row in the four-column layout. */}
        <div aria-hidden="true" className="hidden bg-[var(--surface)] md:block xl:hidden" />
      </div>

      {preview ? (
        <WorkoutPreview
          key={preview.workout.id}
          session={preview.workout}
          day={preview.day}
          href={`/athlete/session/${preview.workout.id}?from=home`}
          trigger={preview.trigger}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </div>
  );
}
