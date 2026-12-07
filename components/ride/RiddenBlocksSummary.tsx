import { SessionBlockBar } from '@/components/tempobuilder/SessionBlockBar';
import type { summarizeRideStructure } from '@/lib/ride/ride-execution';

export function RiddenBlocksSummary({ structure, compliancePct }: {
  structure: NonNullable<ReturnType<typeof summarizeRideStructure>>;
  compliancePct?: number | null;
}) {
  return (
    <section aria-label="Blocks ridden" className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-sm font-medium text-[var(--text)]">Blocks ridden</h3>
        {structure.work ? <p className="data text-sm text-[var(--text)]">{structure.work}</p> : null}
        {compliancePct != null ? <p className="data text-xs text-[var(--text-secondary)]">{compliancePct}% plan compliance</p> : null}
      </div>
      <SessionBlockBar segments={structure.segments} size="compact" />
      <RiddenWorkoutParts workouts={structure.workouts} />
    </section>
  );
}

export function RiddenWorkoutParts({ workouts }: { workouts: NonNullable<ReturnType<typeof summarizeRideStructure>>['workouts'] }) {
  if (workouts.length <= 1) return null;
  return (
    <ul className="space-y-1 text-sm text-[var(--text-secondary)]">
      {workouts.map((workout) => (
        <li key={workout.startSec} className="flex flex-wrap items-baseline gap-x-3">
          <span>{workout.title}</span>
          {workout.work ? <span className="data">{workout.work}</span> : null}
          {workout.compliancePct !== null ? <span className="data text-xs">{workout.compliancePct}% plan compliance</span> : null}
        </li>
      ))}
    </ul>
  );
}
