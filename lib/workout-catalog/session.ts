import { createEmptySessionEditorDraft, type SessionEditorBlock } from '../session-editor.ts';
import { zoneForTarget } from '../workout-zone-intensity.ts';
import type { WorkoutTarget } from '../workout-targets.ts';
import { expandCatalogItems } from './metrics.ts';
import type { CatalogStep, CatalogWorkout } from './types.ts';

function catalogStepTarget(step: Pick<CatalogStep, 'lowPct' | 'highPct'>): WorkoutTarget {
  return { metric: 'power', mode: 'relative', reference: 'ftp', low: step.lowPct, high: step.highPct };
}

/** A block's note: only its cadence target, e.g. "85–95 rpm". */
export function catalogStepNote({ cadence }: { cadence?: [number, number] | null }): string {
  if (!cadence) return '';
  return cadence[0] === cadence[1] ? `${cadence[0]} rpm` : `${cadence[0]}–${cadence[1]} rpm`;
}

/**
 * Canonical editor blocks for a catalog workout. Repeated sets are unrolled because a
 * block's `reps` repeats only that one block; the ride plan ramps warm-up and cool-down
 * ranges in the same direction the catalog intends.
 */
export function catalogWorkoutToEditorBlocks(workout: Pick<CatalogWorkout, 'slug' | 'items'>): SessionEditorBlock[] {
  return expandCatalogItems(workout.items).map((step) => {
    const target = step.kind !== 'pause' ? catalogStepTarget(step) : null;
    return {
      clientId: `catalog-${workout.slug}-${step.index}`,
      id: null,
      kind: step.kind,
      zone: target ? zoneForTarget(target, null) ?? 1 : 1,
      durationSec: step.durationSec,
      reps: null,
      target,
      note: catalogStepNote(step),
      skipped: false,
    };
  });
}

/** A session-editor input (title, summary, blocks) shared by Ride now and Customize. */
export function catalogWorkoutToSessionInput(workout: CatalogWorkout) {
  return {
    title: workout.name,
    summary: workout.summary.trim(),
    blocks: catalogWorkoutToEditorBlocks(workout),
  };
}

export function createCatalogWorkoutDraft(workout: CatalogWorkout) {
  return createEmptySessionEditorDraft({ ...catalogWorkoutToSessionInput(workout), title: `${workout.name} (my version)`, source: 'athlete-library' });
}
