import type { CatalogStep } from '../types.ts';

export function warmup(minutes: number, highPct = 78): CatalogStep {
  return {
    kind: 'warmup',
    durationSec: minutes * 60,
    lowPct: 45,
    highPct,
  };
}

export function work(
  minutes: number,
  pct: number,
  cadence: CatalogStep['cadence'],
): CatalogStep {
  return { kind: 'work', durationSec: minutes * 60, lowPct: pct, highPct: pct, cadence };
}

export function easy(minutes: number, pct = 52): CatalogStep {
  return {
    kind: 'recovery',
    durationSec: minutes * 60,
    lowPct: pct,
    highPct: pct,
  };
}

export function cooldown(minutes: number): CatalogStep {
  return {
    kind: 'cooldown',
    durationSec: minutes * 60,
    lowPct: 40,
    highPct: 55,
  };
}
