import { createEmptySessionEditorDraft, type SessionEditorBlock } from '../session-editor.ts';
import { zoneForTarget } from '../workout-zone-intensity.ts';
import type { WorkoutTarget } from '../workout-targets.ts';
import { RIDE_SPORT } from '../sport.ts';
import { expandCatalogItems, type CatalogFlatStep } from './metrics.ts';
import type { CatalogStep, CatalogWorkout } from './types.ts';

function catalogStepTarget(step: Pick<CatalogStep, 'lowPct' | 'highPct'>): WorkoutTarget {
  return { metric: 'power', mode: 'relative', reference: 'ftp', low: step.lowPct, high: step.highPct };
}

/** Rider-facing note for a block: the step cue, then the cadence cue, as sentences. */
export function catalogStepNote(step: Pick<CatalogFlatStep, 'cue' | 'cadence'>): string {
  const cadence = step.cadence ? (step.cadence[0] === step.cadence[1] ? `${step.cadence[0]} rpm` : `${step.cadence[0]}–${step.cadence[1]} rpm`) : null;
  const cue = step.cue && cadence && !/[.!?]$/.test(step.cue) ? `${step.cue}.` : step.cue;
  return [cue, cadence ? `Cadence ${cadence}` : null].filter(Boolean).join(' ');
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
      zone: target ? zoneForTarget(target, RIDE_SPORT, null) ?? 1 : 1,
      durationSec: step.durationSec,
      reps: null,
      target,
      note: catalogStepNote(step),
      skipped: false,
    };
  });
}

/** Summary plus the full description, so the copied session keeps the how-to-ride text. */
function catalogSessionSummary(workout: Pick<CatalogWorkout, 'summary' | 'description'>): string {
  return [workout.summary.trim(), workout.description.trim()].filter(Boolean).join('\n\n');
}

/** A session-editor input (title, sport, summary, blocks) shared by Ride now, Schedule and Customize. */
export function catalogWorkoutToSessionInput(workout: CatalogWorkout) {
  return {
    sport: RIDE_SPORT,
    title: workout.name,
    summary: catalogSessionSummary(workout),
    blocks: catalogWorkoutToEditorBlocks(workout),
  };
}

export function createCatalogWorkoutDraft(workout: CatalogWorkout) {
  return createEmptySessionEditorDraft({ ...catalogWorkoutToSessionInput(workout), title: `${workout.name} (my version)`, source: 'athlete-library' });
}
