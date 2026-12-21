import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';

export type Spot = readonly [x: number, y: number, z: number];
export const INK = '#20213e', CREAM = '#fff1ca', BRASS = '#ffb942';
const { sin, cos, PI } = Math;

/** A swing between -1 and 1 that takes `period` seconds. */
export const swing = (seconds: number, period: number, phase = 0) => sin((seconds / period + phase) * 2 * PI);

/** 0 until the rider is 78 m away, 1 from 25 m away. */
export function cue(gap: number, begin = 78, end = 25) {
  const t = Math.min(1, Math.max(0, (begin - gap) / (begin - end)));
  return t * t * (3 - 2 * t);
}

/** A round plate that faces the rider, like a coin, clock face or wheel. */
export function plate(k: Shapes, f: Frame, [x, y, z]: Spot, radius: number, depth: number, tint: string, sides = 14, front = radius) {
  const rim = (i: number, r: number, side: number) => [x + r * cos((i * 2 * PI) / sides), y + r * sin((i * 2 * PI) / sides), z + (side * depth) / 2] as const;
  for (let i = 0; i < sides; i++)
    k.poly(f, tint, [rim(i, radius, -1), rim(i + 1, radius, -1), rim(i + 1, front, 1), rim(i, front, 1)], 0.82);
  for (const side of [-1, 1]) k.poly(f, tint, Array.from({ length: sides }, (_, i) => rim(i, side > 0 ? front : radius, side)));
}

/** Part of a hoop that faces the rider, angles in turns from the right and anticlockwise. */
export function hoop(k: Shapes, f: Frame, [x, y, z]: Spot, radius: number, thick: number, tint: string, from = 0, to = 1, steps = 16) {
  const at = (i: number): Spot => {
    const angle = (from + ((to - from) * i) / steps) * 2 * PI;
    return [x + radius * cos(angle), y + radius * sin(angle), z];
  };
  for (let i = 0; i < steps; i++) k.beam(f, at(i), at(i + 1), thick, tint);
}

/** Beams from point to point. */
export function chain(k: Shapes, f: Frame, points: readonly Spot[], thick: number, tint: string, end = thick) {
  for (let i = 1; i < points.length; i++) {
    const width = (n: number) => thick + ((end - thick) * n) / (points.length - 1);
    k.beam(f, points[i - 1], points[i], width(i - 1), tint, width(i));
  }
}

/** Two eyes that look at the approaching rider. */
export function eyes(k: Shapes, f: Frame, [x, y, z]: Spot, apart: number, size: number, white = CREAM) {
  for (const side of [-1, 1]) {
    k.ball(f, x + side * apart, y, z, size, white, size, 7, 4);
    k.ball(f, x + side * apart, y, z + size * 0.62, size * 0.55, INK, size * 0.6, 6, 3);
    k.ball(f, x + side * apart - size * 0.2, y + size * 0.25, z + size * 1.08, size * 0.16, '#ffffff', size * 0.16, 5, 3);
  }
}

/** Clears the plants around something `x` metres out on one side. */
export const room = (x: number, half: number, along = half): Sight['clear'] => [[-along, along, x - half, x + half]];

/**
 * The scattered small things between the sights: one per side every `step` metres, the sides taking turns.
 * `busy` lists the sights they keep away from.
 */
export function fringe(name: string, from: number, to: number, step: number, busy: readonly Sight[], build: (k: Kit, side: -1 | 1, n: number) => void): Sight[] {
  const sights: Sight[] = [];
  for (let n = 0, at = from; at < to; n++, at += step / 2) {
    const side = n % 2 ? 1 : -1;
    const blocked = busy.some((sight) => sight.clear?.some(([before, after, left, right]) =>
      at > sight.at + before - 6 && at < sight.at + after + 6 && (side < 0 ? left < -6 : right > 6)));
    if (!blocked) sights.push({ name, at, build: (k) => build(k, side, n) });
  }
  return sights;
}
