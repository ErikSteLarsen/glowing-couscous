import { LibraryWorkoutMenu } from '@/components/library/LibraryWorkoutMenu';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { primaryButtonClassName } from '@/components/ui';
import { RIDE_SPORT } from '@/lib/sport';

/** On phones Start workout takes its own row, so detail actions line up the same for public and saved workouts. */
export const startTriggerClassName = `${primaryButtonClassName} max-md:min-h-11 max-sm:basis-full`;

export function LibraryWorkoutActions({ slug, name, durationSec, hasSteps }: { slug: string; name: string; durationSec: number; hasSteps: boolean }) {
  const workout = { title: name, durationSec, sport: RIDE_SPORT, status: 'planned', hasSteps };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <WorkoutStartChooser workout={workout} source={{ kind: 'catalog', slug, from: 'library' }} triggerClassName={startTriggerClassName} />
        <LibraryWorkoutMenu slug={slug} name={name} />
      </div>
    </div>
  );
}
