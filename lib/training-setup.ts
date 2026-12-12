import type { PerformanceProfile } from './performance-profile.ts';

export type TrainingSetupTarget = 'heart-rate' | 'cycling';

/** The first Profile value a rider still needs for heart-rate or power targets. */
export function getTrainingSetupTarget(profile: PerformanceProfile): TrainingSetupTarget | null {
  if (profile.heartRateMaxBpm === null) return 'heart-rate';
  return profile.cycling.ftpWatts === null ? 'cycling' : null;
}
