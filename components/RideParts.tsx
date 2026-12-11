import Link from 'next/link';
import { Check } from 'lucide-react';
import { formatPlannedDay, type RideOverview, type RideWorkoutReview } from '@/lib/activity-review';
import { formatDurationExact } from '@/lib/format-duration';

function PlannedWorkoutLink({ workout, children }: { workout: RideWorkoutReview; children: string }) {
  return <Link href={`/athlete/session/${workout.sessionId}`} prefetch={false} className="font-medium text-[var(--brand)] underline underline-offset-2">{children}</Link>;
}

export function RideWorkoutStatus({ workout }: { workout: RideWorkoutReview }) {
  if (workout.countedDone) {
    return <span className="inline-flex items-center gap-1"><Check aria-hidden="true" size={13} className="text-[var(--status-success)]" />Counted as done</span>;
  }
  if (workout.completionPct !== null && workout.completionPct < 50) {
    return <span>Under half done{workout.stillPlanned ? <>, <PlannedWorkoutLink workout={workout}>still planned</PlannedWorkoutLink></> : ''}</span>;
  }
  return null;
}

/** "A", "A and B", "A, B and C". */
function listSeparator(index: number, length: number) {
  if (index === 0) return '';
  return index === length - 1 ? ' and ' : ', ';
}

export function RideStillPlanned({ ride }: { ride: RideOverview }) {
  const workouts = ride.workouts.filter((workout) => workout.stillPlanned);
  if (!workouts.length) return null;
  return (
    <p className="text-[13px] text-[var(--text-secondary)]">
      {workouts.map((workout, index) => (
        <span key={workout.sessionId}>
          {listSeparator(index, workouts.length)}
          <PlannedWorkoutLink workout={workout}>{workout.title}</PlannedWorkoutLink>
        </span>
      ))}
      {workouts.length === 1 ? ' was started but under half done, so it stays planned.' : ' were started but under half done, so they stay planned.'}
    </p>
  );
}

/** The same workout outcomes are shown in review, the shared preview and Home. */
export function RideParts({ ride }: { ride: RideOverview }) {
  return (
    <ul aria-label="In this ride" className="divide-y divide-[var(--border)] text-[13px] text-[var(--text-secondary)]">
      {ride.workouts.map((workout) => (
        <li key={workout.sessionId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className="font-medium text-[var(--text)]">{workout.title}</span>
            {workout.plannedOn ? <span className="text-[var(--text-muted)]">{` · planned ${formatPlannedDay(workout.plannedOn)}`}</span> : null}
          </span>
          <span className="metric-text shrink-0">{workout.completionPct === null ? 'Completion unavailable' : `${workout.completionPct}% done`}</span>
          <span className="basis-full empty:hidden"><RideWorkoutStatus workout={workout} /></span>
        </li>
      ))}
      {ride.freeRideSec > 0 ? (
        <li className="flex items-baseline justify-between gap-3 py-2">
          <span className="font-medium text-[var(--text)]">Free ride</span>
          <span className="metric-text">{formatDurationExact(ride.freeRideSec)}{ride.freeRideParts > 1 ? ` · ${ride.freeRideParts} parts` : ''}</span>
        </li>
      ) : null}
    </ul>
  );
}
