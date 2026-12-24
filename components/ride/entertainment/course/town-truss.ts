import type { Vector3 } from 'three';
import type { Shapes } from './kit';

const STEEL = '#8d969a', HIGH = 5.2, PEAK = 2.6, SPAN = 68;
const STONE = '#8a8278';

/** Which of a bridge's `count` points stand on a pier: a truss reaches far, so they are few. */
export function trussPiers(count: number, length: number) {
  const spans = Math.max(1, Math.round(length / SPAN));
  return Array.from({ length: spans - 1 }, (_, i) => Math.round(((i + 1) * (count - 1)) / spans));
}

/** The steel frame of a truss bridge on both sides of its road, with beams across above it. `at(i, side, up)`: a place on the deck at one of its `count` points. */
export function truss(k: Shapes, count: number, at: (i: number, side: number, up: number) => Vector3, half: number, piers: readonly number[]) {
  const bar = (a: Vector3, b: Vector3, w: number) => k.beam((x, y, z) => a.clone().set(x, y, z), a.toArray(), b.toArray(), w, STEEL);
  const last = count - 1;
  const reach = last / (piers.length + 1) / 2;
  // The frame slopes down at both ends, and rises to a peak over each pier.
  const top = (i: number) => (i === 0 || i === last ? 0.2 : HIGH + PEAK * Math.max(0, ...piers.map((p) => 1 - Math.abs(p - i) / reach)) ** 1.6);
  for (let i = 0; i < last; i++) {
    for (const side of [-half, half]) {
      bar(at(i, side, 0.1), at(i + 1, side, 0.1), 0.32);
      bar(at(i, side, top(i)), at(i + 1, side, top(i + 1)), 0.34);
      if (i) bar(at(i, side, 0.1), at(i, side, top(i)), 0.22);
      if (i && i < last - 1) bar(at(i, side, i % 2 ? top(i) : 0.1), at(i + 1, side, i % 2 ? 0.1 : top(i + 1)), 0.2);
    }
    if (!i) continue;
    bar(at(i, -half, top(i)), at(i, half, top(i)), 0.24);
    if (i < last - 1) bar(at(i, i % 2 ? half : -half, top(i)), at(i + 1, i % 2 ? -half : half, top(i + 1)), 0.13);
  }
}

/** A pier under a truss: a wall of stone across the bridge, wider at its foot, with a cap. `place(side, along, y)`: a point around its middle. */
export function stonePier(k: Shapes, place: (side: number, along: number, y: number) => Vector3, half: number, low: number, high: number) {
  const ring = (side: number, along: number, y: number) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => place(a * side, b * along, y));
  const levels = [ring(half + 1, 2.2, low), ring(half + 0.1, 1.5, high - 0.7), ring(half + 0.5, 1.8, high - 0.7), ring(half + 0.5, 1.8, high)];
  for (let n = 0; n < 3; n++) for (let i = 0; i < 4; i++) k.quad(STONE, levels[n][i], levels[n][(i + 1) % 4], levels[n + 1][(i + 1) % 4], levels[n + 1][i], i % 2 ? 0.86 : 1);
}
