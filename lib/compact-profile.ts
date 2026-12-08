/**
 * A card's intensity shape as sent to the browser. Lists carry hundreds of
 * workouts, and key names repeated on every step were most of their bytes.
 */
export type CompactProfileStep = [startSec: number, durationSec: number, startPct: number, endPct: number, kind: string];

type ProfileStep = { startSec: number; durationSec: number; startPct: number; endPct: number; kind: string };

export function compactProfile(steps: readonly ProfileStep[]): CompactProfileStep[] {
  return steps.map(({ startSec, durationSec, startPct, endPct, kind }) => [startSec, durationSec, startPct, endPct, kind]);
}

/** Back to the steps `CatalogProfile` draws. */
export function expandProfile(profile: readonly CompactProfileStep[]): ProfileStep[] {
  return profile.map(([startSec, durationSec, startPct, endPct, kind]) => ({ startSec, durationSec, startPct, endPct, kind }));
}
