import { Check } from 'lucide-react';
import { SessionBlockBar } from '@/components/tempobuilder/SessionBlockBar';
import { formatDurationExact } from '@/lib/format-duration';
import type { summarizeRideStructure } from '@/lib/ride/ride-execution';

type RideStructure = NonNullable<ReturnType<typeof summarizeRideStructure>>;

export function RiddenBlocksSummary({ structure }: { structure: RideStructure }) {
  return (
    <section aria-label="Blocks ridden" className="space-y-2">
      <h3 className="text-sm font-medium text-[var(--text)]">Blocks ridden</h3>
      <SessionBlockBar segments={structure.segments} size="compact" />
      <RiddenWorkoutFacts workouts={structure.workouts} freeRideSec={structure.freeRideSec} />
    </section>
  );
}

function underHalfNote(notPlanned: boolean | undefined, pending: boolean) {
  if (notPlanned) return 'Under half done, not marked done';
  return pending ? 'Under half done, stays planned' : 'Under half done, still planned';
}

/**
 * Each workout in a ride with the facts the saved review uses: time ridden, % of its planned time done, and whether
 * it counts as done (at least half) or stays planned. `pending` words the outcome for a ride not saved yet;
 * `notPlanned` marks a workout started from My workouts, which has no planned day to stay on.
 */
export function RiddenWorkoutFacts({ workouts, freeRideSec, pending = false }: {
  workouts: Array<RideStructure['workouts'][number] & { notPlanned?: boolean }>;
  freeRideSec: number;
  pending?: boolean;
}) {
  if (!workouts.length) return null;
  return (
    <ul aria-label="Workouts in this ride" className="divide-y divide-[var(--border)] text-[13px] text-[var(--text-secondary)]">
      {workouts.map((workout) => {
        const underHalf = workout.completionPct !== null && workout.completionPct < 50;
        return (
          <li key={workout.sessionId} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2">
            <span className="min-w-0 font-medium text-[var(--text)] [overflow-wrap:anywhere]">{workout.title}</span>
            <span className="metric-text shrink-0">
              {formatDurationExact(workout.riddenSec)} ridden · {workout.completionPct === null ? 'completion unavailable' : `${workout.completionPct}% done`}
            </span>
            {workout.counted ? (
              <span className="inline-flex basis-full items-center gap-1">
                <Check aria-hidden="true" size={13} className="text-[var(--status-success)]" />
                {pending ? 'Will be marked done' : 'Counted as done'}
              </span>
            ) : underHalf ? (
              <span className="basis-full">{underHalfNote(workout.notPlanned, pending)}</span>
            ) : null}
          </li>
        );
      })}
      {freeRideSec > 0 ? (
        <li className="flex items-baseline justify-between gap-3 py-2">
          <span className="font-medium text-[var(--text)]">Free ride</span>
          <span className="metric-text">{formatDurationExact(freeRideSec)} ridden</span>
        </li>
      ) : null}
    </ul>
  );
}
