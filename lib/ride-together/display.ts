/** Where other riders are drawn. Only the picture changes here, never anyone's ride. */

/** `true`: where riders really are. `together`: everyone stays in sight, in the right order. */
export type TogetherMode = 'true' | 'together';

/** Riders closer than about this are drawn where they are; the rest of the road is squeezed. */
const NEAR_M = 4;

/**
 * The gap to draw, metres ahead (+) or behind (−). Keeping together squeezes 100 m into about 16 m and 1 km into
 * 25 m. It never changes who is ahead, so a pass is still a pass and happens when it really happens.
 */
export function shownGap(gapM: number, mode: TogetherMode): number {
  return mode === 'true' ? gapM : NEAR_M * Math.asinh(gapM / NEAR_M);
}

/** "240 m ahead", "1.2 km behind" or "beside you". */
export function gapText(gapM: number): string {
  const away = Math.abs(gapM);
  if (away < 3) return 'beside you';
  const length = away < 995 ? `${away < 100 ? Math.round(away) : Math.round(away / 10) * 10} m` : `${(away / 1000).toFixed(1)} km`;
  return `${length} ${gapM > 0 ? 'ahead' : 'behind'}`;
}
