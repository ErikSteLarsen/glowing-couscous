import type { CatalogStep, CatalogStepKind } from '../types.ts';

type Cadence = [number, number];

function step(
  kind: CatalogStepKind,
  minutes: number,
  lowPct: number,
  highPct: number,
  cue?: string,
  cadence?: Cadence,
): CatalogStep {
  return {
    kind,
    durationSec: Math.round(minutes * 60),
    lowPct,
    highPct,
    ...(cadence ? { cadence } : {}),
    ...(cue ? { cue } : {}),
  };
}

/** Warmup ramps low -> high. */
export const warm = (
  m: number,
  low: number,
  high: number,
  cue?: string,
  cad?: Cadence,
) => step("warmup", m, low, high, cue, cad);
/** Steady (or ranged) work. */
export const work = (
  m: number,
  pct: number,
  cue?: string,
  cad?: Cadence,
  highPct: number = pct,
) => step("work", m, pct, highPct, cue, cad);
/** Easy riding between efforts. */
export const easy = (m: number, pct: number, cue?: string, cad?: Cadence) =>
  step("recovery", m, pct, pct, cue, cad);
/** Cooldown falls high -> low. */
export const cool = (m: number, high: number, low: number, cue?: string) =>
  step("cooldown", m, low, high, cue);

export const paras = (...p: string[]) => p.join("\n\n");
