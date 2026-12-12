import { LibraryWorkoutMenu } from '@/components/library/LibraryWorkoutMenu';
import { WorkoutStartChooser } from '@/components/WorkoutStartChooser';
import { primaryButtonClassName } from '@/components/ui';
import { swimStartNote } from '@/lib/workout-start';
import type { CatalogSport } from '@/lib/workout-catalog/types';

/** On phones Start workout takes its own row, so detail actions line up the same for public and saved workouts. */
export const startTriggerClassName = `${primaryButtonClassName} max-md:min-h-11 max-sm:basis-full`;

export function SwimStartNote() {
  return <p className="max-w-[68ch] text-[13px] text-[var(--text-secondary)]">{swimStartNote}</p>;
}

export function LibraryWorkoutActions({ slug, name, sport, durationSec, hasSteps }: { slug: string; name: string; sport: CatalogSport; durationSec: number; hasSteps: boolean }) {
  const workout = { title: name, durationSec, sport, status: 'planned', hasSteps };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <WorkoutStartChooser workout={workout} source={{ kind: 'catalog', slug, from: 'library' }} triggerClassName={startTriggerClassName} />
        <LibraryWorkoutMenu slug={slug} sport={sport} name={name} />
      </div>
      {sport === 'SWIMMING' ? <SwimStartNote /> : null}
    </div>
  );
}
