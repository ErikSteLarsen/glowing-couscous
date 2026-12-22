import * as T from 'three';
import { tree } from './flora';
import type { Frame, Kit, Point, Shapes } from './kit';
import type { TreeKind } from './land';
import { bunting, person } from './props';

/** Shared colours and small building blocks for the sights along Riverside Flats. */
export type Place = ReturnType<Kit['ground']>;
export const { smoothstep } = T.MathUtils;
export const TINT = {
  milk: '#fff3d9', brick: '#c95039', red: '#e63842', blue: '#147ca2', dark: '#203c49', brass: '#ffc448',
  wood: '#845138', plank: '#b98352', leaf: '#418642', lime: '#9fc552', lilac: '#9966ca', glass: '#76b4c6',
  stone: '#d8c9ad', slate: '#5a7180', pink: '#f2859f', orange: '#f5873d', sky: '#6cc3dc', straw: '#e8c25c',
};
export const TEAM = [TINT.red, TINT.brass, TINT.blue, TINT.milk, TINT.lilac, TINT.orange, TINT.sky, TINT.pink];
const SKIN = ['#e0a37e', '#f1c7a4', '#8d5a3f', '#c58a62'];
const HAIR = ['#3a2a28', '#c98d42', '#1f1c22', '#8a4a2c'];

/** A frame moved, turned (radians, clockwise seen from above) and scaled inside another. */
export function shift(f: Frame, x: number, y: number, z: number, turn = 0, scale = 1): Frame {
  const c = Math.cos(turn) * scale, s = Math.sin(turn) * scale;
  return (u, up, v) => f(x + u * c - v * s, y + up * scale, z + u * s + v * c);
}
/** Like `f`, but what was up now points along the road: for wheels and discs that face the rider. */
export const facing = (f: Frame, x = 0, y = 0, z = 0): Frame => (u, up, v) => f(x + u, y + v, z + up);

const world: Frame = (x, y, z) => new T.Vector3(x, y, z);
export function link(k: Shapes, a: Point, b: Point, thick: number, tint: string) {
  k.beam(world, [a.x, a.y, a.z], [b.x, b.y, b.z], thick, tint);
}
export const pick = <V,>(k: Kit, list: readonly V[]) => list[Math.floor(k.random() * list.length)];

/** People side by side along the road, some cheering. */
export function crowd(k: Kit, along: number, x: number, count: number, cheering = 0.5, rows = 1) {
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < count; i++) {
      const f = k.ground(along + i * 0.95 + k.random() * 0.4 + row * 0.4, x + Math.sign(x) * (row * 1.1 + k.random() * 0.4), (k.random() - 0.5) * 0.6);
      person(k, f, 0, 0, {
        top: pick(k, TEAM), legs: pick(k, ['#2c3448', '#41618a', '#7a5a48']), skin: pick(k, SKIN), hair: pick(k, HAIR),
        cheer: k.random() < cheering, scale: 0.72 + k.random() * 0.36,
      });
    }
}
/** A handful of people that jump up and down together. */
export function jumpers(k: Kit, along: number, x: number, count = 5) {
  const tops = Array.from({ length: count }, () => pick(k, TEAM)), skins = tops.map(() => pick(k, SKIN));
  k.moving(k.ground(along, x), (s, o) => tops.forEach((top, i) => person(s, o, (i % 2) * 0.8, i * 0.85, { top, skin: skins[i], cheer: true, scale: 0.9 + (i % 3) * 0.08 })),
    (object, seconds) => { object.position.y = Math.abs(Math.sin(seconds * 5)) * 0.32; });
}

export function plant(k: Kit, along: number, x: number, kind: TreeKind, h: number) {
  tree(k.face, k.ground(along, x).base.clone(), kind, h, Math.abs(x), k.random());
}

/** A milk-white rail fence that follows the ground. */
export function fence(k: Kit, from: number, to: number, x = 6.2, tint = TINT.milk) {
  let before: Place | null = null;
  for (let d = from; d <= to; d += 3) {
    const f = k.ground(d, x);
    k.box(f, 0, -0.3, 0, 0.14, 1.2, 0.14, tint);
    if (before) for (const y of [0.42, 0.78]) link(k, before(0, y, 0), f(0, y, 0), 0.1, tint);
    before = f;
  }
}

/** Raised beds that run beside the road, with leaves and flower heads. */
export function stripes(k: Kit, o: { from: number; to: number; side: number; near?: number; far?: number; tints: readonly string[]; width?: number; tall?: number; heads?: number }) {
  const { from, to, side, near = 9.5, far = 42, tints, width = 3.7, tall = 0.45, heads = 9 } = o;
  let band = 0;
  for (let x = near; x < far; x += width, band++) {
    const tint = tints[band % tints.length], wide = width * 0.8;
    const cross = (d: number) => [0, 0.2, 0.8, 1].map((u, i) => k.ground(d, side * (x + wide * u))(0, i % 3 ? tall : -0.05, 0));
    let last = cross(from);
    for (let d = from + 3; d <= to; d += 3) {
      const next = cross(d);
      k.quad(TINT.leaf, last[0], last[1], next[1], next[0], 0.85);
      k.quad(tint, last[1], last[2], next[2], next[1], 0.9 + k.random() * 0.12);
      k.quad(TINT.leaf, last[2], last[3], next[3], next[2], 1.05);
      last = next;
      const count = Math.round(heads * Math.max(0.25, 1 - x / 55));
      for (let i = 0; i < count; i++) {
        const u = k.random(), v = k.random(), r = 0.13 + k.random() * 0.09, h = tall + 0.12 + k.random() * 0.25;
        const f = k.ground(d - v * 3, side * (x + wide * (0.05 + 0.9 * u)));
        k.poly(f, tint, [[-r, h, 0], [0, h + r * 1.5, 0], [r, h, 0], [0, h - r, 0]], 1.08);
        k.poly(f, i % 2 ? tint : TINT.lime, [[0, h, -r], [0, h + r * 1.3, 0], [0, h, r], [0, h - r * 2, 0]], 0.9);
      }
    }
  }
}

/** Striped canvas on four poles, with a scalloped edge. The open front faces the road. */
export function awning(k: Shapes, f: Frame, w: number, depth: number, h: number, tint: string, other = TINT.milk) {
  const n = Math.round(depth / 0.5);
  for (let i = 0; i < n; i++) {
    const a = -depth / 2 + (i * depth) / n, b = a + depth / n, color = i % 2 ? other : tint;
    k.poly(f, color, [[-w / 2 - 0.4, h, a], [-w / 2 - 0.4, h, b], [w / 4, h + 0.9, b], [w / 4, h + 0.9, a]]);
    k.poly(f, color, [[w / 4, h + 0.9, a], [w / 4, h + 0.9, b], [w / 2, h + 0.1, b], [w / 2, h + 0.1, a]], 0.85);
    k.poly(f, color, [[-w / 2 - 0.4, h, a], [-w / 2 - 0.4, h, b], [-w / 2 - 0.4, h - 0.28, (a + b) / 2 + 0.12], [-w / 2 - 0.4, h - 0.28, (a + b) / 2 - 0.12]], 0.94);
  }
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.beam(f, [u * w / 2, -0.4, v * depth / 2], [u * w / 2, h + 0.1, v * depth / 2], 0.1, TINT.wood);
}
export function stalls(k: Kit, along: number, x: number, count = 3, goods: readonly string[] = [TINT.brass, TINT.red, TINT.lime]) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + i * 4.2, x);
    awning(k, f, 3, 3.2, 2.5, i % 2 ? TINT.blue : TINT.red);
    k.box(f, -1, -0.3, 0, 0.9, 1.25, 2.9, TINT.wood);
    for (let j = 0; j < 4; j++) {
      const z = -1.05 + j * 0.7;
      k.box(f, -1.1, 0.95, z, 0.75, 0.16, 0.6, TINT.plank);
      for (let n = 0; n < 5; n++) k.ball(f, -1.32 + (n % 3) * 0.2, 1.17 + (n > 2 ? 0.1 : 0), z - 0.15 + (n % 2) * 0.27, 0.13, goods[(i + j) % goods.length], 0.13, 5, 3);
    }
    person(k, f, 0.5, 0.4, { top: pick(k, TEAM), skin: pick(k, SKIN), hair: pick(k, HAIR), cheer: i === 1 });
  }
}

/** A striped parasol over a round table with two guests. */
export function parasol(k: Shapes, f: Frame, tint: string) {
  k.pillar(f, 0, 0, 0, 0.05, 2.7, TINT.milk, 0.05, 5);
  for (let i = 0; i < 8; i++) {
    const p = (n: number): [number, number, number] => [Math.cos((n * Math.PI) / 4) * 1.6, 2.3, Math.sin((n * Math.PI) / 4) * 1.6];
    k.poly(f, i % 2 ? TINT.milk : tint, [p(i), p(i + 1), [0, 3, 0]]);
  }
  k.pillar(f, 0, 0.72, 0, 0.6, 0.07, TINT.milk, 0.6, 8);
  for (const v of [-1, 1]) {
    k.box(f, 0, 0, v * 1.05, 0.5, 0.48, 0.45, TINT.wood);
    k.box(f, 0, 0.5, v * 1.1, 0.34, 0.62, 0.3, v < 0 ? tint : TINT.sky);
    k.ball(f, 0, 1.32, v * 1.08, 0.16, SKIN[v < 0 ? 0 : 2], 0.19, 6, 4);
  }
}

export function flag(k: Shapes, f: Frame, x: number, y: number, z: number, h: number, tint: string, size = 1) {
  k.pillar(f, x, y, z, 0.06, h, TINT.milk, 0.04, 5);
  k.poly(f, tint, [[x, y + h, z], [x + 1.5 * size, y + h - 0.2 * size, z + 0.3], [x + 1.4 * size, y + h - 0.95 * size, z + 0.2], [x, y + h - 0.9 * size, z]]);
}

/** Two poles beside the road and bunting between them, over the riders. */
export function overhead(k: Kit, along: number, tints?: string[], reach = 7.5) {
  const f = k.road(along);
  for (const x of [-reach, reach]) {
    k.pillar(f, x, -1.5, 0, 0.13, 11.2, TINT.milk, 0.09, 6);
    k.ball(f, x, 9.8, 0, 0.24, TINT.brass, 0.24, 6, 4);
  }
  bunting(k, f, [-reach, 9.5, 0], [reach, 9.5, 0], 0.7, tints ?? [TINT.red, TINT.milk, TINT.blue, TINT.brass]);
}

/** Moves something along a line of points. `where` gives 0–1; it is hidden outside that. */
export function travel(k: Kit, points: readonly Point[], build: (s: Shapes, o: Frame) => void, where: (seconds: number, gap: number) => number, roll?: (object: T.Group, seconds: number) => void) {
  const f = k.ground(0, 10), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  const spots = points.map((p) => {
    const dx = p.x - f.base.x, dz = p.z - f.base.z;
    return { x: dx * c - dz * s, y: p.y - f.base.y, z: dx * s + dz * c };
  });
  k.moving(f, build, (object, seconds, gap) => {
    const t = where(seconds, gap);
    object.visible = t > 0 && t < 1;
    // While hidden it waits at an end of the line, never at the frame beside the road.
    const place = Math.max(0, Math.min(1, t)) * (spots.length - 1), i = Math.min(Math.floor(place), spots.length - 2), a = spots[i], b = spots[i + 1], u = place - i;
    const before = spots[Math.max(0, i - 1)], after = spots[Math.min(spots.length - 1, i + 2)];
    object.position.set(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u);
    const dx = (b.x - before.x) * (1 - u) + (after.x - a.x) * u, dz = (b.z - before.z) * (1 - u) + (after.z - a.z) * u;
    object.rotation.y = Math.atan2(-dx, -dz);
    roll?.(object, seconds);
  });
}
export const line = (from: number, to: number, step: number, point: (d: number) => Point) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => point(from + i * step));
/** Forwards 0–1 again and again, once every `period` seconds. */
export const loop = (seconds: number, period: number, start = 0) => (seconds / period + start) % 1;
/** A parked bicycle, seen from the side. */
export function bike(k: Shapes, f: Frame, tint: string) {
  for (const z of [-0.55, 0.55]) for (let i = 0; i < 10; i++) {
    const p = (n: number): [number, number, number] => [0, 0.36 + Math.sin((n * Math.PI) / 5) * 0.35, z + Math.cos((n * Math.PI) / 5) * 0.35];
    k.beam(f, p(i), p(i + 1), 0.05, TINT.dark);
  }
  const joints = { seat: [0, 0.95, 0.2], crank: [0, 0.36, 0.05], head: [0, 0.9, -0.38], rear: [0, 0.36, 0.55], front: [0, 0.36, -0.55] } as const;
  for (const [a, b] of [['seat', 'crank'], ['crank', 'head'], ['head', 'seat'], ['rear', 'seat'], ['rear', 'crank'], ['head', 'front']] as const) k.beam(f, joints[a], joints[b], 0.07, tint);
  k.box(f, 0, 0.95, 0.22, 0.14, 0.07, 0.3, TINT.dark);
  k.beam(f, [-0.25, 1, -0.42], [0.25, 1, -0.42], 0.06, TINT.dark);
}
