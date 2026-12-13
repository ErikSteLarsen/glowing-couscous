import { deriveSessionMetrics } from './session-math.ts';
import type { TempoBlock, TempoZone } from './tempo-blocks.ts';
import { workoutBlockOptions } from './session-editor.ts';
import { normalizeWorkoutTarget } from './workout-targets.ts';

export type TimedBlock = {
  durationSec: number;
  reps?: number | null;
  skipped?: boolean;
};

export type PersistedWorkoutBlock = TimedBlock & {
  kind: string;
  zone: number;
  targetType?: string | null;
  targetMode?: string | null;
  targetReference?: string | null;
  targetLow?: number | null;
  targetHigh?: number | null;
  targetLowDecimal?: string | null;
  targetHighDecimal?: string | null;
  controlMode?: string | null;
  rampDirection?: string | null;
};

export function derivePersistedWorkoutMetrics(
  blocks: PersistedWorkoutBlock[],
  sport?: string,
  options?: Parameters<typeof deriveSessionMetrics>[2],
) {
  return deriveSessionMetrics(blocks.filter((block) => !block.skipped).map((block): TempoBlock => ({
    kind: block.kind === 'warmup' || block.kind === 'recovery' || block.kind === 'cooldown' || block.kind === 'pause'
      ? block.kind
      : 'work',
    zone: block.zone >= 1 && block.zone <= 5 ? Math.round(block.zone) as TempoZone : 2,
    durationSec: block.durationSec,
    reps: block.reps,
    ...workoutBlockOptions(block),
    target: normalizeWorkoutTarget({
      metric: block.targetType,
      mode: block.targetMode,
      reference: block.targetReference,
      low: block.targetLowDecimal ?? block.targetLow,
      high: block.targetHighDecimal ?? block.targetHigh,
    }),
  })), sport, options);
}
