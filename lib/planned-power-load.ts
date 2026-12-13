import type { WorkoutBlockOptions } from './session-editor.ts';
import type { TempoBlockKind } from './tempo-blocks.ts';
import type { WorkoutTarget } from './workout-targets.ts';

export function powerTargetEndpoints(kind: TempoBlockKind, low: number, high: number, direction?: WorkoutBlockOptions['rampDirection']) {
  if (direction === 'up') return { start: low, end: high };
  if (direction === 'down') return { start: high, end: low };
  if (kind === 'warmup') return { start: low, end: high };
  if (kind === 'cooldown') return { start: high, end: low };
  const midpoint = (low + high) / 2;
  return { start: midpoint, end: midpoint };
}

/** Mean of x^n over a linear ramp from a to b. */
export function rampPowerMean(a: number, b: number, n: number): number {
  if (a === b) return a ** n;
  return (b ** (n + 1) - a ** (n + 1)) / ((n + 1) * (b - a));
}

/** Integrates squared FTP fraction over a steady target or linear ramp. */
export function powerStepTss(durationSec: number, start: number, end: number) {
  const meanSquare = (start ** 2 + start * end + end ** 2) / 3;
  return (durationSec / 3600) * meanSquare * 100;
}

export function blockPowerTss(
  kind: TempoBlockKind,
  durationSec: number,
  target: WorkoutTarget | null | undefined,
  ftpWatts: number | null | undefined,
  direction?: WorkoutBlockOptions['rampDirection'],
) {
  if (target?.metric !== 'power') return null;
  const scale = target.mode === 'relative'
    ? target.reference === 'ftp' ? 100 : null
    : ftpWatts;
  if (!scale || scale <= 0 || !Number.isFinite(scale)) return null;
  const { start, end } = powerTargetEndpoints(kind, target.low, target.high, direction);
  return powerStepTss(durationSec, start / scale, end / scale);
}
