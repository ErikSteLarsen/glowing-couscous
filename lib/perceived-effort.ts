export type PerceivedEffort = {
  label: 'Easy' | 'Moderate' | 'Hard' | 'Very hard';
  /** 1 to 4, for a four-step meter. */
  step: 1 | 2 | 3 | 4;
};

/** How hard a workout felt, in words, from the athlete's 1–10 RPE. */
export function perceivedEffort(rpe: number | null | undefined): PerceivedEffort | null {
  if (typeof rpe !== 'number' || !Number.isInteger(rpe) || rpe < 1 || rpe > 10) return null;
  if (rpe <= 3) return { label: 'Easy', step: 1 };
  if (rpe <= 6) return { label: 'Moderate', step: 2 };
  if (rpe <= 8) return { label: 'Hard', step: 3 };
  return { label: 'Very hard', step: 4 };
}
