import * as T from 'three';
import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';

/** Walls, openings and roofs shared by the old buildings of Drammen. */
export type Spot = readonly [x: number, z: number];
export type Wall = { f: Frame; width: number };
type Arch = 'flat' | 'round' | 'point';
export type Opening = {
  w: number;
  h: number;
  arch?: Arch;
  trim?: string;
  /** Width of the surround. */
  edge?: number;
  fill?: string;
  bars?: string;
  /** Upright and level bars. */
  grid?: readonly [number, number];
  sill?: string;
  /** Metres in front of the wall. */
  out?: number;
};
export const GLASS = '#3f5560';

/** A frame moved to (x, y, z) whose z axis points along (ox, oz): x is to the right for someone facing it. */
export function place(f: Frame, x: number, z: number, ox = 0, oz = 1, y = 0): Frame {
  const n = Math.hypot(ox, oz), a = ox / n, b = oz / n;
  return (u, up, v) => f(x + u * b + v * a, y + up, z - u * a + v * b);
}

function area(points: readonly Spot[]) {
  return points.reduce((sum, [x, z], i) => {
    const [p, q] = points[(i + 1) % points.length];
    return sum + x * q - p * z;
  }, 0) / 2;
}

/** One frame for each side of an outline: x along the wall from its middle, z out of it. Side `i` starts at corner `i`. */
export function walls(f: Frame, points: readonly Spot[]): Wall[] {
  const flip = area(points) > 0 ? -1 : 1;
  return points.map(([x, z], i) => {
    const [p, q] = points[(i + 1) % points.length];
    return { f: place(f, (x + p) / 2, (z + q) / 2, (z - q) * flip, (p - x) * flip), width: Math.hypot(p - x, q - z) };
  });
}

/** The wall between two corners, `a` being on the left of someone facing it. */
export function span(f: Frame, a: Spot, b: Spot): Wall {
  return { f: place(f, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[1] - b[1], b[0] - a[0]), width: Math.hypot(b[0] - a[0], b[1] - a[1]) };
}

/** The four walls of a box in the order front, right, back, left (as seen by someone facing its front). */
export function around(f: Frame, w: number, d: number, x = 0, z = 0): [Wall, Wall, Wall, Wall] {
  return [
    { f: place(f, x, z + d / 2, 0, 1), width: w }, { f: place(f, x + w / 2, z, 1, 0), width: d },
    { f: place(f, x, z - d / 2, 0, -1), width: w }, { f: place(f, x - w / 2, z, -1, 0), width: d },
  ];
}

/** Upright walls on an outline, closed on top. */
export function prism(k: Shapes, f: Frame, points: readonly Spot[], low: number, high: number, tint: string, top = tint) {
  points.forEach(([x, z], i) => {
    const [p, q] = points[(i + 1) % points.length];
    k.quad(tint, f(x, low, z), f(p, low, q), f(p, high, q), f(x, high, z));
  });
  const flat = points.map(([x, z]) => new T.Vector2(x, z));
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(flat, [])) k.face(top, 1, ...[a, b, c].map((i) => f(points[i][0], high, points[i][1])));
}

/** The outline pushed outwards, for bands, cornices and eaves. */
export function grow(points: readonly Spot[], by: number): Spot[] {
  const s = area(points) > 0 ? by : -by, n = points.length;
  return points.map((p, i) => {
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n];
    const u = new T.Vector2(p[1] - a[1], a[0] - p[0]).normalize(), v = new T.Vector2(b[1] - p[1], p[0] - b[0]).normalize();
    const m = u.clone().add(v).multiplyScalar(s / Math.max(0.35, 1 + u.dot(v)));
    return [p[0] + m.x, p[1] + m.y];
  });
}

/** A band round an outline. */
export function band(k: Shapes, f: Frame, points: readonly Spot[], y: number, h: number, tint: string, out = 0.12) {
  prism(k, f, grow(points, out), y, y + h, tint);
}

/** A box that narrows towards the top; zero gives a pyramid. */
export function taper(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, d: number, h: number, w2: number, d2: number, tint: string) {
  const at = (u: number, v: number, top: boolean) => f(x + (u * (top ? w2 : w)) / 2, top ? y + h : y, z + (v * (top ? d2 : d)) / 2);
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  ring.forEach(([u, v], i) => {
    const [p, q] = ring[(i + 1) % 4];
    k.quad(tint, at(u, v, false), at(p, q, false), at(p, q, true), at(u, v, true), i % 2 ? 0.95 : 1);
  });
  if (w2 && d2) k.quad(tint, at(-1, -1, true), at(1, -1, true), at(1, 1, true), at(-1, 1, true));
}

/** A hipped roof with eaves; `inset` less than half its depth leaves a flat top. */
export function hipped(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, d: number, h: number, tint: string, eaves = 0.5, inset = Math.min(w, d) / 2 + eaves) {
  const a = w + eaves * 2, b = d + eaves * 2;
  k.box(f, x, y - 0.12, z, a, 0.2, b, tint, 0.8);
  taper(k, f, x, y + 0.08, z, a, b, h, Math.max(0.05, a - inset * 2), Math.max(0.05, b - inset * 2), tint);
}

/** A many-sided drum or spire with a flat side to the front. */
export function drum(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, h: number, tint: string, top = r, sides = 8) {
  const turn = Math.PI / 2 - Math.PI / sides;
  k.pillar(place(f, x, z, Math.sin(turn), Math.cos(turn)), 0, y, 0, r, h, tint, top, sides, top > 0);
}

function outline(w: number, h: number, arch: Arch, edge: number) {
  const a = w / 2 + edge, tip = h + edge;
  if (arch === 'flat') return [[-a, 0], [a, 0], [a, tip], [-a, tip]];
  const points = [[-a, 0], [a, 0]], round = arch === 'round', rise = round ? a : a * 1.55, spring = tip - rise;
  if (round) for (let i = 0; i <= 8; i++) points.push([a * Math.cos((i * Math.PI) / 8), spring + a * Math.sin((i * Math.PI) / 8)]);
  else {
    const side = [[1, 0], [0.93, 0.36], [0.72, 0.66], [0.4, 0.88]];
    for (const [u, v] of side) points.push([a * u, spring + rise * v]);
    points.push([0, tip]);
    for (const [u, v] of side.reverse()) points.push([-a * u, spring + rise * v]);
  }
  return points;
}

/** A window or door on a wall frame, standing on (x, y). */
export function opening(k: Shapes, f: Frame, x: number, y: number, o: Opening) {
  const { w, h, arch = 'flat', trim, edge = 0.22, fill = GLASS, bars, grid = [1, 1], sill, out = 0 } = o;
  const plate = (tint: string, by: number, z: number) => k.poly(f, tint, outline(w, h, arch, by).map(([u, v]) => [x + u, y + v, z] as const));
  if (trim) plate(trim, edge, out + 0.08);
  plate(fill, 0, out + (trim ? 0.15 : 0.08));
  if (bars) {
    const z = out + 0.2, t = Math.min(0.12, w * 0.09);
    const strip = (a: number, b: number, c: number, d: number) => k.poly(f, bars, [[a, b, z], [c, b, z], [c, d, z], [a, d, z]]);
    for (let i = 1; i <= grid[0]; i++) {
      const u = x - w / 2 + (w * i) / (grid[0] + 1);
      strip(u - t / 2, y, u + t / 2, y + h - (arch === 'flat' ? 0 : w * 0.1));
    }
    for (let i = 1; i <= grid[1]; i++) {
      const v = y + ((arch === 'flat' ? h : h - w * 0.4) * i) / (grid[1] + 1);
      strip(x - w / 2, v - t / 2, x + w / 2, v + t / 2);
    }
  }
  if (sill) k.box(f, x, y - 0.2, out + 0.14, w + edge * 2 + 0.2, 0.2, 0.28, sill);
}

/** Evenly spread places on a wall. */
export function bays(count: number, width: number, x = 0) {
  return Array.from({ length: count }, (_, i) => x - width / 2 + (width * (i + 0.5)) / count);
}
export function row(k: Shapes, f: Frame, xs: readonly number[], y: number, o: Opening) {
  for (const x of xs) opening(k, f, x, y, o);
}

/** A corbelled parapet with teeth, as on a toy castle. */
export function battlement(k: Shapes, f: Frame, width: number, y: number, h: number, tint: string, out = 0.35) {
  const n = Math.max(2, Math.round(width / 0.75)), step = width / n;
  k.box(f, 0, y + h * 0.3, out / 2 - 0.15, width, h * 0.42, out + 0.3, tint);
  for (let i = 0; i < n; i++) k.box(f, -width / 2 + (i + 0.5) * step, y, out / 2 - 0.1, step * 0.42, h * 0.31, out + 0.06, tint, 0.95);
  const teeth = Math.max(2, Math.round(width / 1.7)), gap = width / teeth;
  for (let i = 0; i < teeth; i++) k.box(f, -width / 2 + (i + 0.5) * gap, y + h * 0.72, out / 2 + 0.05, gap * 0.6, h * 0.28, out * 0.7, tint);
}

/** Bricks laid as dentils under the eaves. */
export function dentils(k: Shapes, f: Frame, width: number, y: number, tint: string, step = 0.7, size = 0.3) {
  const n = Math.round(width / step);
  for (let i = 0; i < n; i++) k.box(f, -width / 2 + ((i + 0.5) * width) / n, y, 0.12, size, size, 0.28, tint);
}

export function clock(k: Shapes, f: Frame, x: number, y: number, r: number, face = '#f7f2e4', hand = '#23262b') {
  const disc = (tint: string, size: number, z: number) => k.poly(f, tint, Array.from({ length: 14 }, (_, i) => [x + size * Math.cos((i * Math.PI) / 7), y + size * Math.sin((i * Math.PI) / 7), z] as const));
  disc(hand, r * 1.12, 0.09);
  disc(face, r, 0.16);
  for (let i = 0; i < 12; i++) {
    const c = Math.cos((i * Math.PI) / 6), s = Math.sin((i * Math.PI) / 6);
    k.beam(f, [x + c * r * 0.76, y + s * r * 0.76, 0.2], [x + c * r * 0.92, y + s * r * 0.92, 0.2], r * 0.08, hand);
  }
  k.beam(f, [x, y, 0.24], [x - r * 0.38, y + r * 0.3, 0.24], r * 0.13, hand);
  k.beam(f, [x, y, 0.24], [x + r * 0.12, y + r * 0.75, 0.24], r * 0.09, hand);
}

export function cross(k: Shapes, f: Frame, x: number, y: number, z: number, h: number, tint: string) {
  const t = h * 0.09;
  k.ball(f, x, y, z, h * 0.13, tint, h * 0.13, 6, 4);
  k.box(f, x, y, z, t, h, t, tint);
  k.box(f, x, y + h * 0.62, z, h * 0.5, t, t, tint);
}

const STROKES: Record<string, string> = {
  A: '0024 2440 1232', B: '0004 0434 3433 3322 0222 2231 3130 3000', C: '4004 4404 0040', D: '0004 0424 2443 4341 4120 2000',
  E: '0004 0444 0232 0040', G: '4404 0400 0040 4042 4222', H: '0004 4044 0242', I: '2024', J: '4441 4120 2001', K: '0004 0244 0240', L: '0400 0040',
  M: '0004 0422 2244 4440', N: '0004 0440 4044', O: '0004 0444 4440 4000', P: '0004 0444 4442 4202', R: '0004 0444 4442 4202 2240',
  S: '4404 0402 0242 4240 4000', T: '0444 2420', U: '0400 0040 4044', V: '0420 2044', Å: '0024 2440 1232 1535', Ø: '0004 0444 4440 4000 0044',
};
/** Raised capitals centred on x; `h` is their height. */
export function letters(k: Shapes, f: Frame, text: string, x: number, y: number, z: number, h: number, tint: string) {
  const s = h / 4, w = h * 0.72, gap = h * 0.32;
  let left = x - (text.length * (w + gap) - gap) / 2;
  for (const letter of text) {
    for (const stroke of (STROKES[letter] ?? '').split(' ').filter(Boolean)) {
      const [a, b, c, d] = [...stroke].map(Number);
      k.beam(f, [left + (a * w) / 4, y + b * s, z], [left + (c * w) / 4, y + d * s, z], h * 0.17, tint);
    }
    left += w + gap;
  }
}

export function pole(k: Shapes, f: Frame, x: number, y: number, z: number, h: number) {
  k.pillar(f, x, y, z, 0.09, h, '#f4f1e8', 0.04, 5);
  k.ball(f, x, y + h, z, 0.14, '#d9b04a', 0.14, 5, 3);
}
/** The long pennant flown on poles in Norway. */
function pennant(k: Shapes, f: Frame, length = 3.6) {
  const red = '#ba2b3a', white = '#f7f4ec', blue = '#26406f';
  const at = (t: number, half: number, z = 0): [number, number, number] => [t * length, -0.25 - t * 0.9 + half * (1 - t), Math.sin(t * 5) * 0.25 + z];
  for (let i = 0; i < 5; i++) for (const [tint, half, z] of [[red, 0.42, 0], [white, 0.2, 0.02], [blue, 0.1, 0.04], [white, 0.2, -0.02], [blue, 0.1, -0.04]] as const)
    k.poly(f, tint, [at(i / 5, half, z), at((i + 1) / 5, half, z), at((i + 1) / 5, -half, z), at(i / 5, -half, z)]);
}
/** A pennant in the wind at the top of a pole that `spot` finds in the landmark's own frame. */
export function flying(spot: (f: Frame) => T.Vector3): NonNullable<Landmark['moving']>[number] {
  const top = spot((x, y, z) => new T.Vector3(x, y, z));
  return {
    build: (k, f) => pennant(k, f),
    update(object, seconds) {
      object.position.copy(top);
      object.rotation.y = -0.4 + Math.sin(seconds * 0.7) * 0.2 + Math.sin(seconds * 3.1) * 0.05;
    },
  };
}
