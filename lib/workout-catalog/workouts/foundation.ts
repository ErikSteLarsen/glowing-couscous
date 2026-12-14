import type { CatalogWorkout } from '../types.ts';
import { recoveryWorkouts } from './foundation-recovery.ts';
import { enduranceWorkouts } from './foundation-endurance.ts';
import { tempoWorkouts } from './foundation-tempo.ts';
import { cadenceSkillsWorkouts } from './foundation-cadence-skills.ts';
import { testWorkouts } from './foundation-test.ts';

/**
 * Foundation workouts: recovery, endurance, tempo, cadence skills and tests.
 * All targets are % of FTP. Durations are authored in minutes (fractions of
 * 0.25 allowed) and converted to seconds, so every step is a multiple of 15 s.
 */

export const foundationWorkouts: CatalogWorkout[] = [
  ...recoveryWorkouts,
  ...enduranceWorkouts,
  ...tempoWorkouts,
  ...cadenceSkillsWorkouts,
  ...testWorkouts,
];
