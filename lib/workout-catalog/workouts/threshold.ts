import type { CatalogWorkout } from '../types.ts';
import { sweetSpotWorkouts } from './threshold-sweet-spot.ts';
import { steadyThresholdWorkouts } from './threshold-steady.ts';
import { overUnderWorkouts } from './threshold-over-under.ts';
import { climbingWorkouts } from './threshold-climbing.ts';

export const thresholdWorkouts: CatalogWorkout[] = [
  ...sweetSpotWorkouts,
  ...steadyThresholdWorkouts,
  ...overUnderWorkouts,
  ...climbingWorkouts,
];
