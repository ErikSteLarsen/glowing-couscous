import type { CatalogStep, CatalogStepKind } from '../types.ts';

type Cadence = [number, number];

function step(
  kind: CatalogStepKind,
  minutes: number,
  lowPct: number,
  highPct: number,
  cadence?: Cadence,
): CatalogStep {
  return {
    kind,
    durationSec: Math.round(minutes * 60),
    lowPct,
    highPct,
    ...(cadence ? { cadence } : {}),
  };
}

/** Warmup ramps low -> high. */
export const warm = (
  m: number,
  low: number,
  high: number,
  cad?: Cadence,
) => step("warmup", m, low, high, cad);
/** Steady (or ranged) work. */
export const work = (
  m: number,
  pct: number,
  cad?: Cadence,
  highPct: number = pct,
) => step("work", m, pct, highPct, cad);
/** Easy riding between efforts. */
export const easy = (m: number, pct: number, cad?: Cadence) =>
  step("recovery", m, pct, pct, cad);
/** Cooldown falls high -> low. */
export const cool = (m: number, high: number, low: number) =>
  step("cooldown", m, low, high);
