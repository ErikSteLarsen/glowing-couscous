import type { PerformanceProfile } from './performance-profile.ts';
import type { WorkoutTarget } from './workout-targets.ts';

export type ResolvedWorkoutTarget = { low: number; high: number; unit: 'W' | 'bpm' };

export function resolveWorkoutTarget(target: WorkoutTarget, profile: PerformanceProfile | null | undefined): ResolvedWorkoutTarget | null {
  if (target.metric === 'rpe') return null;
  if (target.mode === 'absolute') return { low: target.low, high: target.high, unit: target.metric === 'power' ? 'W' : 'bpm' };
  if (!profile) return null;
  if (target.reference === 'ftp' && profile.cycling.ftpWatts) return scaled(target, profile.cycling.ftpWatts, 'W');
  if (target.reference === 'max-hr' && profile.heartRateMaxBpm) {
    const low = target.low <= 55
      ? Math.floor(profile.heartRateMaxBpm * target.low / 100)
      : Math.floor(profile.heartRateMaxBpm * target.low / 100) + 1;
    const high = target.high >= 100
      ? profile.heartRateMaxBpm
      : Math.floor(profile.heartRateMaxBpm * target.high / 100);
    // The +1 keeps adjacent zones from sharing a boundary; a single-value or very narrow
    // target would then end below its start, so collapse it to the nearest whole bpm.
    if (low > high) {
      const value = Math.round(profile.heartRateMaxBpm * (target.low + target.high) / 200);
      return { low: value, high: value, unit: 'bpm' };
    }
    return { low, high, unit: 'bpm' };
  }
  if (target.reference === 'threshold-hr' && profile.cycling.thresholdHrBpm) return scaled(target, profile.cycling.thresholdHrBpm, 'bpm');
  return null;
}

export function formatWorkoutTarget(target: WorkoutTarget): string {
  const range = target.low === target.high ? formatNumber(target.low) : `${formatNumber(target.low)}-${formatNumber(target.high)}`;
  if (target.metric === 'rpe') return `RPE ${range}`;
  if (target.mode === 'relative') {
    const reference = target.reference === 'ftp' ? 'FTP' : target.reference === 'max-hr' ? 'Olympiatoppen HRmax' : 'threshold HR';
    return `${range}% ${reference}`;
  }
  return `${range}\u00A0${target.metric === 'power' ? 'W' : 'bpm'}`;
}

export function formatResolvedWorkoutTarget(target: WorkoutTarget, profile: PerformanceProfile | null | undefined): string | null {
  const resolved = resolveWorkoutTarget(target, profile);
  if (!resolved) return null;
  const high = resolved.high;
  return `${formatNumber(resolved.low)}${resolved.low === high ? '' : `-${formatNumber(high)}`}\u00A0${resolved.unit}`;
}

export function missingProfileAction(target: WorkoutTarget): string | null {
  if (target.mode !== 'relative') return null;
  if (target.reference === 'ftp') return 'Add your FTP to see watts.';
  if (target.reference === 'max-hr') return 'Add your maximum heart rate to see heart rate in bpm.';
  return 'Add your threshold heart rate to see bpm.';
}

function scaled(target: WorkoutTarget, reference: number, unit: 'W' | 'bpm'): ResolvedWorkoutTarget { return { low: Math.round(reference * target.low / 100), high: Math.round(reference * target.high / 100), unit }; }
function formatNumber(value: number) { return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''); }
