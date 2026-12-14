import { powerTargetEndpoints } from '../planned-power-load.ts';
import type { SessionEditorBlock } from '../session-editor.ts';
import type { PerformanceProfile } from '../performance-profile.ts';
import { expandExecutableBlocks, workoutStepsSignature } from '../workout-blocks.ts';
import { resolveWorkoutTarget } from '../workout-target-resolution.ts';

export type RidePlanStep = {
  /** Matches `ExecutionStep.id` so both views describe the same repetition. */
  id: string;
  kind: SessionEditorBlock['kind'];
  zone: number;
  startSec: number;
  durationSec: number;
  /** Resolved watt range, or null for free ride (no power target or no FTP). */
  lowWatts: number | null;
  highWatts: number | null;
  /** Ramp endpoints. Equal for steady steps; null for free ride. */
  startWatts: number | null;
  endWatts: number | null;
  cadenceRpm?: number;
  cue?: string;
  controlMode?: 'resistance' | 'free';
};

export type RidePlan = { steps: RidePlanStep[]; totalSec: number; ftpWatts: number | null };

export function planSignature(plan: RidePlan): string {
  return workoutStepsSignature(plan.steps);
}

/**
 * Builds ERG targets from the same ordered repetitions as `createExecutionSteps`.
 * Steady steps target the range midpoint. Warm-ups with a range ramp low to high and
 * cool-downs ramp high to low, which is how a range on those blocks reads on a trainer.
 */
export function createRidePlan(blocks: SessionEditorBlock[], profile?: PerformanceProfile | null): RidePlan {
  let startSec = 0;
  const steps = expandExecutableBlocks(blocks).map((block) => {
    const resolved = block.controlMode !== 'free' && block.target?.metric === 'power' ? resolveWorkoutTarget(block.target, profile) : null;
    const low = resolved?.unit === 'W' ? resolved.low : null;
    const high = resolved?.unit === 'W' ? resolved.high : null;
    const endpoints = low !== null && high !== null ? powerTargetEndpoints(block.kind, low, high, block.rampDirection) : null;
    const steadyWatts = endpoints && endpoints.start === endpoints.end ? Math.round(endpoints.start) : null;
    const step: RidePlanStep = {
      id: block.stepId,
      kind: block.kind,
      zone: block.zone,
      startSec,
      durationSec: Math.max(0, Math.round(block.durationSec)),
      lowWatts: low,
      highWatts: high,
      startWatts: steadyWatts ?? endpoints?.start ?? null,
      endWatts: steadyWatts ?? endpoints?.end ?? null,
      ...(block.cadenceRpm ? { cadenceRpm: block.cadenceRpm } : {}),
      ...(block.note ? { cue: block.note } : {}),
      ...(block.controlMode ? { controlMode: block.controlMode } : {}),
    };
    startSec += step.durationSec;
    return step;
  });
  return { steps, totalSec: startSec, ftpWatts: profile?.cycling.ftpWatts ?? null };
}

export function applyBias(watts: number, biasPct: number): number {
  return Math.max(0, Math.round(watts * (1 + biasPct / 100)));
}

/** ERG target for a position inside a step, after the rider's intensity bias. */
export function targetWattsAt(step: RidePlanStep | undefined, offsetSec: number, biasPct = 0): number | null {
  if (!step || step.startWatts === null || step.endWatts === null) return null;
  const fraction = step.durationSec > 0 ? Math.min(1, Math.max(0, offsetSec / step.durationSec)) : 0;
  return applyBias(step.startWatts + (step.endWatts - step.startWatts) * fraction, biasPct);
}

/** Ramps are pushed in small increments rather than every second. */
export function ergTargetChanged(previous: number | null, next: number | null, step = 5): boolean {
  if (previous === null || next === null) return previous !== next;
  return Math.abs(next - previous) >= step;
}

export function planHasPowerTargets(plan: RidePlan): boolean {
  return plan.steps.some((step) => step.startWatts !== null);
}

/** "75→175" for a ramp, "75" for a steady target, after the rider's bias; null when the step has no watts. */
export function stepWattsText(step: RidePlanStep | undefined, biasPct = 0): string | null {
  if (!step || step.startWatts === null || step.endWatts === null) return null;
  const start = applyBias(step.startWatts, biasPct);
  const end = applyBias(step.endWatts, biasPct);
  return start === end ? String(start) : `${start}→${end}`;
}

/** The quiet chip under the ride cue, "90 rpm"; null when the step has no cadence target. */
export function cadenceTargetChip(step: RidePlanStep | undefined): string | null {
  return step?.cadenceRpm ? `${step.cadenceRpm} rpm` : null;
}

/** Muted hint beside the live cadence value, "target 90". */
export function cadenceTargetHint(step: RidePlanStep | undefined): string | null {
  return step?.cadenceRpm ? `target ${step.cadenceRpm}` : null;
}
