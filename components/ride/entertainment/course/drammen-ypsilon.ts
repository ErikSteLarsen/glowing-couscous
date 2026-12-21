import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';

/** Ypsilon, the white footbridge of 2008. Its middle is the fork by the two masts; the long leg goes to Union Brygge. */
type Spot = [number, number, number];
const WHITE = '#f4f8fd', SHADE = '#dde3e8';
const LEGS = [
  { to: [-57, 73], y: 2.5, half: 2.1, bow: 0.9, stays: 10 },
  { to: [-8, -44.6], y: 3.4, half: 1.6, bow: 0.5, stays: 6 },
  { to: [44, -4], y: 3.6, half: 1.6, bow: 0.5, stays: 6 },
] as const;
const FORK = 7.1;

function leg(k: Shapes, f: Frame, o: (typeof LEGS)[number]) {
  const long = Math.hypot(...o.to), ux = o.to[0] / long, uz = o.to[1] / long;
  const at = (s: number, u: number, y: number): Spot => {
    const v = s / long;
    return [ux * s - uz * u, FORK + (o.y - FORK) * v + o.bow * 4 * v * (1 - v) + y, uz * s + ux * u];
  };
  const steps = Math.round(long / 4.5), across: ReadonlyArray<readonly [number, number, string]> = [[-1, 0, '#d2d1ca'], [1, 0, WHITE], [1.04, -0.35, WHITE], [0.4, -1, SHADE], [-0.4, -1, WHITE], [-1.04, -0.35, WHITE]];
  for (let n = 0; n < steps; n++) {
    const a = (n * long) / steps, b = a + long / steps;
    across.forEach(([u, y, tint], j) => {
      const [v, z] = across[(j + 1) % across.length];
      k.quad(tint, f(...at(a, u * o.half, y)), f(...at(b, u * o.half, y)), f(...at(b, v * o.half, z)), f(...at(a, v * o.half, z)));
    });
    for (const side of [-1, 1]) {
      const edge = side * o.half, lean = side * 0.3;
      if (n) for (const s of [a, a + long / steps / 2]) k.beam(f, at(s, edge, -0.1), at(s, edge + lean, 1.2), 0.13, WHITE, 0.07);
      k.beam(f, at(a, edge + lean, 1.2), at(b, edge + lean, 1.2), 0.12, WHITE);
      for (const y of [0.35, 0.65, 0.95]) k.quad(SHADE, f(...at(a, edge + lean * y, y)), f(...at(b, edge + lean * y, y)), f(...at(b, edge + lean * y, y + 0.04)), f(...at(a, edge + lean * y, y + 0.04)));
    }
  }
  return { at, long };
}
function build(k: Shapes, f: Frame) {
  const [main, north, east] = LEGS.map((o) => leg(k, f, o));
  // Across the long leg: right is towards the east arm. The masts lean 5 m back, away from the long span.
  const long = Math.hypot(57, 73), ax = 57 / long, az = -73 / long;
  const mast = (side: number, y: number): Spot => [-az * side * 3.1 + ax * (y / 47) * 5, y, ax * side * 3.1 + az * (y / 47) * 5];
  for (const side of [-1, 1]) {
    k.beam(f, mast(side, 0.4), mast(side, 24), 0.85, WHITE, 1.15);
    k.beam(f, mast(side, 24), mast(side, 47), 1.15, WHITE, 0.25);
    const arm = side < 0 ? north : east, arms = side < 0 ? LEGS[1] : LEGS[2];
    for (let n = 0; n < LEGS[0].stays; n++) k.beam(f, mast(side, 32 + n * 0.75), main.at(8 + n * 8.6, -side * LEGS[0].half, 0), 0.11, WHITE);
    for (let n = 0; n < arms.stays; n++) for (const edge of [-1, 1]) k.beam(f, mast(side, 32.5 + n * 1.1), arm.at(7 + n * 6.6, edge * arms.half, 0), 0.1, WHITE);
  }
  k.beam(f, mast(-1, 39.5), mast(1, 39.5), 0.14, WHITE);
  k.beam(f, mast(-1, 6), mast(1, 6), 0.7, WHITE);
  k.poly(f, '#d2d1ca', [[-3, FORK + 0.02, 1], [-1.8, FORK + 0.02, -3.2], [2.8, FORK + 0.02, -2], [2.6, FORK + 0.02, 2.2]]);
  k.pillar(f, 0, -4.5, 0, 4.6, 5.2, '#b9b6ad', 4.4, 12);
  k.pillar(f, 0, 0.7, 0, 3.6, 0.35, '#c8c5bc', 3.6, 12);
  for (const [i, wide] of [[0, 6], [1, 4.5], [2, 4.5]]) { const [x, z] = LEGS[i].to; k.box(f, x, -3, z, wide, LEGS[i].y + 2.4, wide * 0.7, '#bdb9af'); }
}
export const ypsilon: Landmark = { name: 'Ypsilon', at: [-371, -410], base: 0, reach: 100, build };
