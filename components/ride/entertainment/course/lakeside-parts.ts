import { Vector3 } from 'three';
import type { Frame, Kit, Shapes } from './kit';

export type Place = ReturnType<Kit['ground']>;

/** The festival colours shared by the whole loop. */
export const hue = {
  red: '#c4372d', scarlet: '#f34d32', cream: '#ffedc2', ochre: '#e9a635', gold: '#ffc448', petrol: '#206063', navy: '#233648',
  glass: '#5196a0', wood: '#784436', plank: '#ad673e', bark: '#493236', stone: '#786c71', slate: '#484957', snow: '#fff5e6', light: '#ffcb65',
} as const;

const { sin, cos, PI, max, min } = Math;

/** The same directions as `f`, starting from another point in it. Movers turn about this point. */
export function shifted(f: Place, x: number, y: number, z: number): Place {
  const base = f(x, y, z);
  return Object.assign((u: number, up: number, v: number) => f(x + u, y + up, z + v), { base, yaw: f.yaw, side: f.side });
}

/** From 0 far ahead to 1 as the rider comes close, and back to 0 once passed. */
export const approach = (gap: number) => max(0, min(1, (55 - gap) / 35)) * max(0, min(1, (gap + 15) / 15));

/** Height of the ground beside `f`, measured from its base, so a row of things can each stand on the land. */
export const settle = (k: Kit, f: Place, along: number, x: number) => k.ground(along, x).base.y - f.base.y;

/** A disc facing the approaching rider. */
export function disc(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, tint: string, sides = 12) {
  k.poly(f, tint, Array.from({ length: sides }, (_, i) => [x + r * cos((i * 2 * PI) / sides), y + r * sin((i * 2 * PI) / sides), z] as const));
}

/** A wheel standing upright with its axle along x, or along z. */
export function wheel(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, width: number, tint = '#2b2a33', hub = '#cfc3ad', axle: 'x' | 'z' = 'x') {
  const turned: Frame = axle === 'x' ? (u, up, v) => f(x + up - width / 2, y + u, z + v) : (u, up, v) => f(x + u, y + v, z + up - width / 2);
  k.pillar(turned, 0, 0, 0, r, width, tint, r, 10);
  k.pillar(turned, 0, -0.03, 0, r * 0.5, width + 0.06, hub, r * 0.5, 8);
}

/** The race emblem: two cream triangles on red, facing the rider. */
export function diamond(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, h: number, ground: string = hue.red, mark: string = hue.cream) {
  k.box(f, x, y, z, w, h, 0.08, ground);
  for (const side of [-0.05, 0.05])
    k.poly(f, mark, [[x, y + h * 0.15, z + side], [x + w * 0.35, y + h / 2, z + side], [x, y + h * 0.85, z + side], [x - w * 0.35, y + h / 2, z + side]]);
}

export function flag(k: Shapes, f: Frame, x: number, z: number, o: { y?: number; h?: number; race?: boolean } = {}) {
  const { y = 0, h = 4.8, race } = o;
  k.beam(f, [x, y - 0.4, z], [x, y + h, z], 0.09, hue.navy);
  k.ball(f, x, y + h + 0.06, z, 0.12, hue.gold, 0.12, 6, 3);
  const top = y + h - 1.5;
  if (race) return diamond(k, f, x + 1.2, top, z, 2.3, 1.4, hue.gold, hue.petrol);
  k.box(f, x + 1.2, top, z, 2.3, 1.4, 0.04, hue.red);
  k.box(f, x + 0.85, top, z, 0.3, 1.4, 0.07, hue.cream);
  k.box(f, x + 1.2, top + 0.55, z, 2.3, 0.3, 0.07, hue.cream);
  k.box(f, x + 0.85, top, z, 0.14, 1.4, 0.1, hue.navy);
  k.box(f, x + 1.2, top + 0.63, z, 2.3, 0.14, 0.1, hue.navy);
}

/** A boat's hull lying along x with the bow at +x. `sharp` tapers the stern as well. */
export function hull(k: Shapes, f: Frame, o: { length: number; beam: number; side: number; draught?: number; sheer?: number; tint: string; trim?: string; deck?: string; sharp?: boolean; band?: string }) {
  const { length, beam, side, draught = 0.6, sheer = side * 0.45, tint, trim = hue.cream, deck = hue.plank, sharp, band } = o;
  const steps = [-1, -0.8, -0.45, 0, 0.45, 0.75, 0.92, 1];
  const half = (t: number) => (beam / 2) * (t < 0 && !sharp ? 1 - 0.18 * t * t : max(0.02, 1 - Math.abs(t) ** 2.6));
  const rail = (t: number) => side + sheer * t * t;
  for (let i = 1; i < steps.length; i++) {
    const [a, b] = [steps[i - 1], steps[i]];
    const point = (t: number, share: number, y: number, v: number) => f((t * length) / 2 * (share < 1 ? 0.9 : 1), y, v * half(t) * share);
    for (const v of [-1, 1]) {
      k.quad(tint, point(a, 0.55, -draught, v), point(b, 0.55, -draught, v), point(b, 1, rail(b), v), point(a, 1, rail(a), v), v > 0 ? 1 : 0.85);
      k.quad(trim, point(a, 1.02, rail(a) - side * 0.16, v), point(b, 1.02, rail(b) - side * 0.16, v), point(b, 1.02, rail(b) + 0.06, v), point(a, 1.02, rail(a) + 0.06, v));
      if (band) k.quad(band, point(a, 1.01, rail(a) * 0.3, v), point(b, 1.01, rail(b) * 0.3, v), point(b, 1.015, rail(b) * 0.48, v), point(a, 1.015, rail(a) * 0.48, v));
    }
    k.quad(deck, point(a, 1, rail(a) - side * 0.2, -1), point(b, 1, rail(b) - side * 0.2, -1), point(b, 1, rail(b) - side * 0.2, 1), point(a, 1, rail(a) - side * 0.2, 1));
  }
  if (!sharp) k.quad(tint, f(-length / 2, -draught, -half(-1) * 0.55), f(-length / 2, -draught, half(-1) * 0.55), f(-length / 2, rail(-1), half(-1)), f(-length / 2, rail(-1), -half(-1)), 0.8);
}

/** A pine standing in `f`, for scenes that need one in an exact place. */
export function pine(k: Shapes, f: Frame, x: number, z: number, h: number, o: { y?: number; tint?: string; snow?: boolean } = {}) {
  const { y = 0, tint = '#1f4a48', snow } = o;
  k.pillar(f, x, y - 0.5, z, h * 0.03, h * 0.4, hue.bark, h * 0.02, 5, false);
  for (let i = 0; i < 3; i++) {
    k.pillar(f, x, y + h * (0.16 + i * 0.25), z, h * (0.22 - i * 0.05), h * 0.36, tint, 0, 7);
    if (snow) k.pillar(f, x, y + h * (0.32 + i * 0.25), z, h * (0.125 - i * 0.025), h * 0.205, hue.snow, 0, 7);
  }
}

/** A lumpy cliff buttress that goes `root` metres down into the land. */
export function crag(k: Shapes, f: Frame, x: number, z: number, w: number, h: number, tints: readonly string[] = [hue.slate, hue.stone, '#886e74'], root = 4) {
  k.pillar(f, x, -root, z, w * 0.62, root + h * 0.55, tints[0], w * 0.52, 6);
  k.pillar(f, x + w * 0.12, h * 0.5, z - w * 0.1, w * 0.54, h * 0.3, tints[1], w * 0.36, 5);
  k.pillar(f, x + w * 0.2, h * 0.78, z, w * 0.36, h * 0.22, tints[2 % tints.length], w * 0.14, 5);
}

/** Points already in the sight's own space, such as those from `k.along`. */
export const world: Frame = (x, y, z) => new Vector3(x, y, z);
export const triple = (p: Vector3): [number, number, number] => [p.x, p.y, p.z];

/** Ground kept free of trees on one side: from the shoulder out to `out`, and a view of it on the approach. */
export function open(side: number, half: number, out: number, before = 15): readonly [number, number, number, number] {
  return [-half - before, half + 5, side < 0 ? -out : 3.2, side < 0 ? -3.2 : out];
}
