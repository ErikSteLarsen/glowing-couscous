// Colors point at the theme's zone tokens in app/globals.css, so every surface shares one palette.
export const TEMPO_ZONE_META = {
  1: { label: 'Z1', name: 'Easy', solid: 'var(--color-zone-1)', tint: 'var(--color-zone-1-tint)', factor: 0.55 },
  2: { label: 'Z2', name: 'Endurance', solid: 'var(--color-zone-2)', tint: 'var(--color-zone-2-tint)', factor: 0.7 },
  3: { label: 'Z3', name: 'Tempo', solid: 'var(--color-zone-3)', tint: 'var(--color-zone-3-tint)', factor: 0.85 },
  4: { label: 'Z4', name: 'Threshold', solid: 'var(--color-zone-4)', tint: 'var(--color-zone-4-tint)', factor: 0.98 },
  5: { label: 'Z5', name: 'VO2 max', solid: 'var(--color-zone-5)', tint: 'var(--color-zone-5-tint)', factor: 1.1 },
} as const;

export type TempoZone = keyof typeof TEMPO_ZONE_META;
export type TempoBlockKind = 'warmup' | 'work' | 'recovery' | 'cooldown' | 'pause';

import type { WorkoutTarget } from './workout-targets.ts';

export type TempoBlock = {
  controlMode?: 'resistance' | 'free' | null;
  rampDirection?: 'up' | 'down' | null;
  kind: TempoBlockKind;
  zone: TempoZone;
  durationSec: number;
  reps?: number | null;
  target?: WorkoutTarget | null;
};

export function getTempoZoneMeta(zone: number) {
  return TEMPO_ZONE_META[(zone in TEMPO_ZONE_META ? zone : 1) as TempoZone];
}
