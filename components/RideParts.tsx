import { Check } from 'lucide-react';
import { type RideOverview, type RideWorkoutReview } from '@/lib/activity-review';
import { formatDurationExact } from '@/lib/format-duration';

export function RideWorkoutStatus({ workout }: { workout: RideWorkoutReview }) {
  if (workout.countedDone) {
    return <span className="inline-flex items-center gap-1"><Check aria-hidden="true" size={13} className="text-[var(--status-success)]" />Counted as done</span>;
  }
  if (workout.completionPct !== null && workout.completionPct < 50) {
    return <span>Under half done</span>;
  }
  return null;
}

export function RideParts({ ride }: { ride: RideOverview }) {
  return (
    <ul aria-label="In this ride" className="divide-y divide-[var(--border)] text-[13px] text-[var(--text-secondary)]">
      {ride.workouts.map((workout) => (
        <li key={workout.sessionId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <span className="font-medium text-[var(--text)]">{workout.title}</span>
          </span>
          <span className="metric-text shrink-0">{formatDurationExact(workout.riddenSec)}</span>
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
