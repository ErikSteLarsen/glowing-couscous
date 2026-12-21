import { MathUtils, Vector3 } from 'three';
import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';

export type Spot = ReturnType<Kit['ground']>;
type Tint = string | readonly string[];

export const INK = '#20213e', CREAM = '#fff1ca', BRASS = '#ffb942';
export const TURN = Math.PI * 2;

/** Turned a little towards the road, so faces meet the approaching rider. */
const INWARD = 0.26;
export const standing = (k: Kit, along: number, x: number, turn = INWARD): Spot => k.ground(along, x, x < 0 ? turn : -turn);
/** In the air, `up` metres above the road whatever the ground does there. */
export const hovering = (k: Kit, along: number, x: number, up: number, turn = INWARD): Spot =>
  k.ground(along, x, x < 0 ? turn : -turn, up - k.rise(along, x));

/** The same frame with its origin moved, for the pivot of a moving part. */
export const shifted = (f: Spot, x: number, y: number, z: number): Spot =>
  Object.assign((u: number, v: number, w: number) => f(u + x, v + y, w + z), { base: f(x, y, z), yaw: f.yaw, side: f.side });

/** Goes from 0 to 1 while the rider comes from 78 to 25 m away, and stays there. */
export const onCue = (gap: number) => 1 - MathUtils.smoothstep(gap, 25, 78);

/** A round tube through points, each with its own radius: necks, horns, tails, handles. */
export function tube(k: Shapes, f: Frame, path: ReadonlyArray<readonly [x: number, y: number, z: number, r: number]>, tint: Tint, sides = 7, capped = true) {
  const middles = path.map(([x, y, z]) => f(x, y, z));
  const across = new Vector3(0.31, 0.2, 0.93);
  const rings = middles.map((middle, i) => {
    const along = middles[Math.min(i + 1, middles.length - 1)].clone().sub(middles[Math.max(i - 1, 0)]).normalize();
    across.addScaledVector(along, -across.dot(along)).normalize();
    const other = along.clone().cross(across);
    return Array.from({ length: sides + 1 }, (_, j) => {
      const angle = ((j % sides) / sides) * TURN, r = path[i][3];
      return middle.clone().addScaledVector(across, Math.cos(angle) * r).addScaledVector(other, Math.sin(angle) * r);
    });
  });
  const tintOf = (i: number) => (typeof tint === 'string' ? tint : tint[i % tint.length]);
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < sides; j++) k.quad(tintOf(i - 1), rings[i - 1][j], rings[i - 1][j + 1], rings[i][j + 1], rings[i][j]);
  if (!capped) return;
  for (const i of [0, rings.length - 1])
    for (let j = 0; j < sides; j++) k.face(tintOf(Math.max(0, i - 1)), 1, middles[i], rings[i][j], rings[i][j + 1]);
}

/** Part of a hoop standing upright and facing the rider. Angles start at the right and go up. */
export function hoop(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, thick: number, tint: Tint, from = 0, to = TURN, steps = 12) {
  tube(k, f, Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / steps;
    return [x + Math.cos(angle) * r, y + Math.sin(angle) * r, z, thick] as const;
  }), tint, 5, to - from < TURN);
}

/** A flat upright disc facing the rider. */
export function disc(k: Shapes, f: Frame, tint: string, x: number, y: number, z: number, r: number, sides = 12, ry = r) {
  k.poly(f, tint, Array.from({ length: sides }, (_, i) => [x + Math.cos((i / sides) * TURN) * r, y + Math.sin((i / sides) * TURN) * ry, z] as const));
}

/** A shape turned on a lathe: radius, height and the colour from there up. */
export function turned(k: Shapes, f: Frame, x: number, y: number, z: number, profile: ReadonlyArray<readonly [r: number, up: number, tint: string]>, sides = 10) {
  for (let i = 1; i < profile.length; i++) {
    const [r, up, tint] = profile[i - 1], [top, next] = profile[i];
    k.pillar(f, x, y + up, z, r, next - up || 0.001, tint, top, sides, i === profile.length - 1);
  }
}

export function eye(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, look = 0) {
  k.ball(f, x, y, z, r, CREAM, r, 8, 5);
  k.ball(f, x + look * r * 0.4, y, z + r * 0.62, r * 0.55, INK, r * 0.62, 7, 4);
  k.ball(f, x + look * r * 0.4 - r * 0.18, y + r * 0.25, z + r * 1.12, r * 0.16, '#ffffff', r * 0.16, 5, 3);
}

/** Cream stem, flattened cap with pale spots, and a glowing skirt underneath. */
export function mushroom(k: Shapes, f: Frame, o: { x?: number; y?: number; z?: number; h: number; r: number; cap: string; lean?: number; stem?: string }) {
  const { x = 0, y = 0, z = 0, h, r, cap, lean = 0, stem = '#f3dfc3' } = o;
  const thick = Math.max(0.16, r * 0.2), top = x + lean;
  tube(k, f, [[x, y - 1.2, z, thick * 1.5], [x + lean * 0.2, y + h * 0.3, z, thick], [top, y + h, z, thick * 0.85]], [stem, '#ffeed2'], 7, false);
  k.glow(() => k.pillar(f, top, y + h - r * 0.13, z, r * 0.52, r * 0.15, '#ffc765', r * 0.93, 9, false));
  turned(k, f, top, y + h, z, [[r * 0.95, 0, cap], [r, r * 0.12, cap], [r * 0.82, r * 0.38, cap], [r * 0.42, r * 0.58, cap], [0.02, r * 0.63, cap]], 9);
  for (let i = 0; i < 4; i++) {
    const angle = 0.5 + i * 0.75;
    k.ball(f, top + Math.cos(angle) * r * 0.76, y + h + r * (0.36 - 0.05 * (i % 2)), z + Math.sin(angle) * r * 0.76, r * 0.13, CREAM, r * 0.09, 6, 3);
  }
}

/** A cloud of overlapping balls, `w` metres wide. */
export function cloud(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, tints: readonly [string, string] = ['#fff8ec', '#ffe9d6']) {
  for (const [u, up, r] of [[-0.36, 0, 0.17], [-0.14, 0.07, 0.24], [0.12, 0.05, 0.27], [0.35, 0, 0.18], [0, -0.04, 0.22]])
    k.ball(f, x + u * w, y + up * w, z + (r - 0.2) * w, r * w, tints[r > 0.2 ? 0 : 1], r * w * 0.72, 8, 5);
}

/** Small clusters at even distances along one side, left out wherever a landmark has cleared the ground. */
export function fringe(landmarks: readonly Sight[], name: string, from: number, to: number, step: number, offsets: readonly [near: number, far: number], build: (k: Kit, x: number, index: number) => void): Sight[] {
  const [near, far] = offsets;
  const sights: Sight[] = [];
  for (let at = from, index = 0; at < to; at += step, index++) {
    const x = near + (far - near) * ((index * 0.618) % 1);
    const taken = landmarks.some((sight) => sight.clear?.some(([a, b, left, right]) =>
      at > sight.at + a - 3 && at < sight.at + b + 3 && x > left - 3 && x < right + 3));
    if (!taken) sights.push({ name, at, clear: [[-5, 5, x - 5, x + 5]], build: (k) => build(k, x, index) });
  }
  return sights;
}
