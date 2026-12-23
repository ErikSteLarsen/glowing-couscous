/** How other riders are described on screen. */

/** "240 m ahead", "1.2 km behind" or "beside you". */
export function gapText(gapM: number): string {
  const away = Math.abs(gapM);
  if (away < 3) return 'beside you';
  const length = away < 995 ? `${away < 100 ? Math.round(away) : Math.round(away / 10) * 10} m` : `${(away / 1000).toFixed(1)} km`;
  return `${length} ${gapM > 0 ? 'ahead' : 'behind'}`;
}
