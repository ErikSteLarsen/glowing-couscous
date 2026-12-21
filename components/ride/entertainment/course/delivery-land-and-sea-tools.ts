import * as T from 'three';
import type { Frame, Kit, Shapes } from './kit';

export type Place = ReturnType<Kit['ground']>;
export type Spot = readonly [x: number, y: number, z: number];
export const INK = '#20213e', CREAM = '#fff1ca', BRASS = '#ffb942';

/** 0 while the thing is far ahead, 1 once the rider is close, and it stays there after passing. */
export const cue = (gap: number, from = 78, to = 25) => T.MathUtils.smoothstep(from - gap, 0, from - to);

/** A place for something that turns around a point of another frame. */
export function pivot(f: Place, x: number, y: number, z: number): Place {
  return Object.assign((u: number, v: number, w: number) => f(x + u, y + v, z + w), { base: f(x, y, z), yaw: f.yaw, side: f.side });
}

/** A turned or scaled frame inside another. Turning by `yaw` -PI/2 points +z at the road. */
export function posed(f: Frame, [x, y, z]: Spot, { pitch = 0, yaw = 0, roll = 0, scale = 1 }): Frame {
  const matrix = new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ')),
    new T.Vector3(scale, scale, scale),
  );
  return (u, v, w) => {
    const p = new T.Vector3(u, v, w).applyMatrix4(matrix);
    return f(p.x, p.y, p.z);
  };
}

export type Ring = readonly [along: number, height: number, halfWidth: number, halfHeight: number];
/** A smooth animal body: oval rings along z, with a pale underside. */
export function body(k: Shapes, f: Frame, rings: readonly Ring[], back: string, belly: string, sides = 12) {
  const at = ([z, y, w, h]: Ring, i: number) => {
    const angle = ((i + 0.5) * 2 * Math.PI) / sides;
    return f(w * Math.cos(angle), y + h * Math.sin(angle), z);
  };
  for (let r = 1; r < rings.length; r++)
    for (let i = 0; i < sides; i++) {
      const height = Math.sin(((i + 1) * 2 * Math.PI) / sides);
      k.quad(height < -0.4 ? belly : back, at(rings[r - 1], i), at(rings[r - 1], i + 1), at(rings[r], i + 1), at(rings[r], i), 0.9 + 0.1 * height);
    }
}

/** Joined bars from thick to thin: necks, tentacles, stems. */
export function limb(k: Shapes, f: Frame, spots: readonly Spot[], thick: number, thin: number, tint: string) {
  const size = (i: number) => thick + ((thin - thick) * i) / (spots.length - 1);
  for (let i = 1; i < spots.length; i++) k.beam(f, spots[i - 1], spots[i], size(i - 1), tint, size(i));
}

/** A round plate facing the rider. */
export function disc(k: Shapes, f: Frame, [x, y, z]: Spot, r: number, thick: number, tint: string, sides = 14) {
  k.pillar(posed(f, [x, y, z], { pitch: Math.PI / 2 }), 0, 0, 0, r, thick, tint, r, sides);
}

/** A big cartoon eye that looks along +z. */
export function eye(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, white = CREAM) {
  k.ball(f, x, y, z, r, white, r, 9, 6);
  k.ball(f, x, y, z + r * 0.55, r * 0.62, INK, r * 0.68, 8, 5);
  k.ball(f, x + r * 0.2, y + r * 0.3, z + r * 1.08, r * 0.2, '#ffffff', r * 0.2, 6, 3);
}

/** A half ball with its open side down. */
export function dome(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, h: number, tint: string, sides = 12) {
  k.pillar(f, x, y, z, r, h * 0.45, tint, r * 0.93, sides, false);
  k.pillar(f, x, y + h * 0.45, z, r * 0.93, h * 0.35, tint, r * 0.6, sides, false);
  k.pillar(f, x, y + h * 0.8, z, r * 0.6, h * 0.2, tint, r * 0.12, sides);
}

/** A six-sided pencil standing on its end, its tip up. */
export function pencil(k: Shapes, f: Frame, length: number, r: number, tint: string, rubber = false) {
  k.pillar(f, 0, 0, 0, r, length, tint, r, 6, false);
  for (const v of [-1, 1]) k.box(f, 0, 0, v * r * 0.88, r * 0.5, length, 0.06, '#fff1ca', 0.95);
  if (rubber) {
    k.pillar(f, 0, 0, 0, r * 1.08, r * 0.9, '#d6dbe0', r * 1.08, 6);
    k.pillar(f, 0, -r, 0, r, r, '#f28a94', r, 6, false);
  }
  k.pillar(f, 0, length, 0, r, r * 2.1, '#f3d3a0', r * 0.32, 6, false);
  k.pillar(f, 0, length + r * 2.1, 0, r * 0.32, r * 0.75, tint, 0.02, 6, false);
}

/** A closed book lying flat, its spine towards the rider. */
export function book(k: Shapes, f: Frame, w: number, h: number, depth: number, cover: string, trim = BRASS) {
  k.box(f, 0, 0, 0, w, h * 0.12, depth, cover);
  k.box(f, 0, h * 0.88, 0, w, h * 0.12, depth, cover);
  k.box(f, 0, h * 0.12, -depth * 0.02, w * 0.94, h * 0.76, depth * 0.9, CREAM);
  for (const u of [0.3, 0.5, 0.7]) k.box(f, 0, h * u, -depth * 0.02, w * 0.95, h * 0.035, depth * 0.91, '#dcc79c');
  k.box(f, 0, 0, depth * 0.47, w, h, depth * 0.06, cover, 0.95);
  for (const u of [-0.36, 0.36]) k.box(f, w * u, 0, depth * 0.505, w * 0.035, h, 0.08, trim);
  k.box(f, 0, h * 0.35, depth * 0.505, w * 0.42, h * 0.3, 0.08, trim);
}

/** Where a small roadside cluster stands, and dice for its variant. The first few numbers of a sight are always low. */
export function cluster(k: Kit, x: number, scale: number) {
  for (let i = 0; i < 4; i++) k.random();
  return posed(k.ground(0, x), [0, 0, 0], { scale });
}
