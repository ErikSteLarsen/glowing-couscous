import { Check } from 'lucide-react';
import { type RideWorkoutReview } from '@/lib/activity-review';

export function RideWorkoutStatus({ workout }: { workout: RideWorkoutReview }) {
  if (workout.countedDone) {
    return <span className="inline-flex items-center gap-1"><Check aria-hidden="true" size={13} className="text-[var(--status-success)]" />Counted as done</span>;
  }
  if (workout.completionPct !== null && workout.completionPct < 50) {
    return <span>Under half done</span>;
  }
  return null;
}
