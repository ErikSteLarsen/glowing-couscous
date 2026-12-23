import * as T from 'three';
import { tree } from './flora';
import type { Frame, Kit, Point, Shapes } from './kit';
import type { Sight, TreeKind } from './land';
import { person } from './props';
import { link, pick, shift, type Place } from './riverside-parts';

/** Building parts shared by the western half of the World Tour: streets, quays, façades, planting and boats. */
export { link, pick, shift, type Place };
export type Spot = readonly [x: number, z: number];
export type Corner = [number, number, number];
export const INK = '#193541', CHALK = '#f8ebd2', IRON = '#26343c';
const { cos, sin, PI, hypot, max, sign } = Math;
const { smoothstep } = T.MathUtils;

/**
 * Standing on the ground square to the road, front towards it. Unlike `k.ground`, `x` is the true distance from the road
 * on a bend. A positive `turn` swings the front towards the approaching rider on either side.
 */
export function beside(k: Kit, along: number, x: number, turn = 0): Place {
  const wanted = k.along(along, x, 0), side = sign(x);
  let d = along, out = x, spot = k.ground(d, out);
  for (let i = 0; i < 6; i++) {
    d += (spot.base.z - wanted.z) * 0.8;
    out += wanted.x - spot.base.x;
    spot = k.ground(d, out);
  }
  const { yaw } = k.ground(along, x, turn * side), c = cos(yaw), s = sin(yaw);
  const base = new T.Vector3(wanted.x, spot.base.y, wanted.z);
  const f = (u: number, up: number, v: number) => new T.Vector3(base.x + u * side * c + v * s, base.y + up, base.z - u * side * s + v * c);
  return Object.assign(f, { base, yaw, side });
}
/** Like `beside`, but on the surface of the water. */
export function onWater(k: Kit, along: number, x: number, turn = 0): Place {
  const f = beside(k, along, x, turn);
  f.base.y = k.afloat(along, x).base.y;
  return f;
}
/** Another place in the directions of `f`, for something that moves there. */
export function placeIn(f: Place, x: number, y: number, z: number): Place {
  const base = f(x, y, z);
  return Object.assign((u: number, up: number, v: number) => f(x + u, y + up, z + v), { base, yaw: f.yaw, side: f.side });
}
/** From 0 when far ahead to 1 when the rider is close, and it stays there while they pass. */
export const cue = (gap: number) => 1 - smoothstep(gap, 25, 110);

/** A wall seen from outside: `u` runs from corner `a` to corner `b`, and the third number comes out of the wall, to the right of that line. */
export function wallFrame(f: Frame, a: Spot, b: Spot): Frame {
  const length = hypot(b[0] - a[0], b[1] - a[1]), c = (b[0] - a[0]) / length, s = (b[1] - a[1]) / length;
  return (u, y, out) => f(a[0] + u * c - out * s, y, a[1] + u * s + out * c);
}
/** The front of something, `x` from the centre of its frame. `u` runs along the road from the middle. */
export const front = (f: Frame, x = 0): Frame => (u, y, out) => f(x - out, y, u);
/** The end that the approaching rider sees. */
export const end = (f: Frame, z: number): Frame => (u, y, out) => f(u, y, z + out);

export function panel(k: Shapes, g: Frame, u: number, y: number, out: number, w: number, h: number, tint: string, shade = 1) {
  k.quad(tint, g(u - w / 2, y, out), g(u + w / 2, y, out), g(u + w / 2, y + h, out), g(u - w / 2, y + h, out), shade);
}
/** A flat opening with a round or pointed head, `h` high to the top. */
export function arch(k: Shapes, g: Frame, u: number, y: number, out: number, w: number, h: number, tint: string, pointed = false) {
  const r = w / 2, rise = pointed ? r * 1.35 : r, spring = y + h - rise, corners: Corner[] = [[u - r, y, out], [u + r, y, out]];
  for (let i = 0; i <= 8; i++) {
    const a = (i * PI) / 8;
    corners.push([u + cos(a) * r, spring + (pointed ? 1 - Math.abs(cos(a)) ** 1.6 : sin(a)) * rise, out]);
  }
  k.poly(g, tint, corners);
}
/** An upright block with any convex plan. `top` shrinks the upper outline towards the middle. */
export function prism(k: Shapes, f: Frame, plan: readonly Spot[], y: number, h: number, tint: string, top = 1, lid = tint) {
  const mx = plan.reduce((sum, [x]) => sum + x, 0) / plan.length, mz = plan.reduce((sum, [, z]) => sum + z, 0) / plan.length;
  const upper = plan.map(([x, z]): Corner => [mx + (x - mx) * top, y + h, mz + (z - mz) * top]);
  for (const [i, [x, z]] of plan.entries()) {
    const j = (i + 1) % plan.length;
    k.quad(tint, f(x, y, z), f(plan[j][0], y, plan[j][1]), f(...upper[j]), f(...upper[i]));
  }
  if (top > 0) k.poly(f, lid, upper);
}
/** A hipped roof. `ridge` is the length of its top edge, which runs along z. */
export function hip(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, h: number, depth: number, tint: string, ridge = max(0, depth - w)) {
  const [a, b, c, d] = [f(x - w / 2, y, z - depth / 2), f(x + w / 2, y, z - depth / 2), f(x + w / 2, y, z + depth / 2), f(x - w / 2, y, z + depth / 2)];
  const [p, q] = [f(x, y + h, z - ridge / 2), f(x, y + h, z + ridge / 2)];
  k.quad(tint, a, d, q, p, 1.04);
  k.quad(tint, b, c, q, p, 0.9);
  k.face(tint, 0.96, a, b, p);
  k.face(tint, 1, c, d, q);
  k.quad(tint, a, b, c, d, 0.6);
}
export function merlons(k: Shapes, f: Frame, plan: readonly Spot[], y: number, tint: string, o: { w?: number; h?: number; gap?: number; thick?: number; pointed?: boolean } = {}) {
  const { w = 0.9, h = 1, gap = 0.7, thick = 0.5, pointed } = o;
  for (const [i, a] of plan.entries()) {
    const b = plan[(i + 1) % plan.length], length = hypot(b[0] - a[0], b[1] - a[1]), g = wallFrame(f, a, b);
    const count = Math.max(1, Math.round(length / (w + gap)));
    for (let n = 0; n < count; n++) {
      const u = ((n + 0.5) * length) / count;
      k.box(g, u, y, 0, w, h, thick, tint);
      if (pointed) k.poly(g, tint, [[u - w / 2, y + h, thick / 2], [u + w / 2, y + h, thick / 2], [u, y + h * 1.6, 0]]);
    }
  }
}

export type WindowGrid = { columns: number; rows: number; span: number; y: number; storey: number; w?: number; h?: number; frame?: string; glass?: string; lit?: (column: number, row: number) => boolean; bars?: boolean; round?: boolean; sill?: string; shutters?: string };
/** Rows of windows with frames, glazing bars and sills. */
export function windows(k: Shapes, g: Frame, o: WindowGrid) {
  const { columns, rows, span, y, storey, w = 0.95, h = 1.6, frame = CHALK, glass = '#54737c', lit, bars = true, round, sill = frame, shutters } = o;
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const u = ((column + 0.5) / columns - 0.5) * span, low = y + row * storey;
    k.box(g, u, low - 0.14, 0.02, w + 0.3, h + 0.28, 0.14, frame);
    const glaze = () => round ? arch(k, g, u, low, 0.15, w, h, glass) : panel(k, g, u, low, 0.15, w, h, lit?.(column, row) ? '#ffc073' : glass, row % 2 ? 1 : 0.92);
    if (lit?.(column, row)) k.glow(glaze);
    else glaze();
    if (bars) {
      panel(k, g, u, low, 0.19, 0.06, h, frame);
      panel(k, g, u, low + h * 0.6, 0.19, w, 0.06, frame);
    }
    k.box(g, u, low - 0.24, 0.12, w + 0.42, 0.12, 0.3, sill);
    if (shutters) for (const v of [-1, 1]) k.box(g, u + v * (w * 0.75 + 0.17), low - 0.04, 0.05, w * 0.46, h + 0.08, 0.12, shutters);
  }
}
/** A thin iron balcony on a façade. */
export function balcony(k: Shapes, g: Frame, u: number, y: number, w: number, deep = 0.75, tint = IRON) {
  k.box(g, u, y - 0.14, deep / 2, w, 0.14, deep, '#cfc0a6');
  k.box(g, u, y + 0.88, deep, w, 0.06, 0.06, tint);
  const bars = Math.round(w / 0.28);
  for (let i = 0; i <= bars; i++) panel(k, g, u - w / 2 + (i * w) / bars, y, deep, 0.045, 0.9, tint);
  for (const v of [-1, 1]) k.box(g, u + (v * w) / 2, y + 0.88, deep / 2, 0.05, 0.05, deep, tint);
}

/** Ground covering that follows the road and the land, from `near` to `far` metres out. */
export function strip(k: Kit, from: number, to: number, near: number, far: number, tint: string, up = 0.13, step = 4) {
  const lanes = Math.max(1, Math.ceil(Math.abs(far - near) / 3)), rows = Math.max(1, Math.round((to - from) / step));
  const row = (i: number) => Array.from({ length: lanes + 1 }, (_, n) => {
    const { base } = beside(k, from + ((to - from) * i) / rows, near + ((far - near) * n) / lanes);
    base.y += up;
    return base;
  });
  let last = row(0);
  for (let i = 1; i <= rows; i++) {
    const next = row(i);
    for (let n = 0; n < lanes; n++) k.quad(tint, last[n], last[n + 1], next[n + 1], next[n], 0.96 + ((i * 7 + n * 5) % 4) * 0.02);
    last = next;
  }
}
/** Worn paving slabs of uneven size, some of them missing. */
export function slabs(k: Kit, from: number, to: number, near: number, far: number, tints: readonly string[], keep = 0.8) {
  const size = 1.3, lanes = Math.round(Math.abs(far - near) / size), wide = (far - near) / lanes;
  for (let d = from; d < to - size; d += size) for (let n = 0; n < lanes; n++) {
    if (k.random() > keep) continue;
    const inner = near + n * wide + 0.05, outer = inner + wide * 0.92, shift = (n % 2) * 0.5, long = size * 0.94;
    const corner = (along: number, x: number) => { const { base } = beside(k, along, x); base.y += 0.09; return base; };
    k.quad(pick(k, tints), corner(d + shift, inner), corner(d + shift, outer), corner(d + shift + long, outer), corner(d + shift + long, inner), 0.94 + k.random() * 0.1);
  }
}
/** A bar that follows the land beside the road, for kerbs, rails, gutters and copings. */
export function rail(k: Kit, from: number, to: number, x: number, up: number, thick: number, tint: string, step = 4) {
  const rows = Math.max(1, Math.round((to - from) / step));
  let last: Point | null = null;
  for (let i = 0; i <= rows; i++) {
    const { base } = beside(k, from + ((to - from) * i) / rows, x);
    base.y += up;
    if (last) link(k, last, base, thick, tint);
    last = base;
  }
}
/** A wall with a coping that steps gently with the ground. */
export function wallRun(k: Kit, from: number, to: number, x: number, h: number, tint: string, cap: string, o: { thick?: number; roofed?: boolean; step?: number } = {}) {
  const { thick = 0.5, roofed, step = 4 } = o, count = Math.max(1, Math.round((to - from) / step)), length = (to - from) / count;
  for (let i = 0; i < count; i++) {
    const f = beside(k, from + (i + 0.5) * length, x);
    k.box(f, 0, -1, 0, thick, h + 1, length * 1.05, tint, 0.96 + (i % 3) * 0.025);
    if (roofed) k.roof(f, 0, h, 0, thick + 0.7, 0.45, length * 1.0, cap, cap, 'z');
    else k.box(f, 0, h, 0, thick + 0.2, 0.18, length * 1.05, cap);
  }
}
/** A flat stone quay ending in a wall that drops into the water, `edge` metres from the road. */
export function quay(k: Kit, from: number, to: number, edge: number, o: { paving: string; wall: string; cap: string; near?: number }) {
  const { paving, wall, cap, near = 6.4 } = o, side = sign(edge), reach = Math.abs(edge), step = 4, rows = Math.round((to - from) / step);
  // Level with the road at least, even where the next shore lies lower.
  const top = (d: number) => max(k.along(d, side * near, 0).y + 0.08, ...[near, 9, 12].map((x) => beside(k, d, side * x).base.y + 0.14));
  const row = (i: number) => {
    const d = from + ((to - from) * i) / rows, places = [near, (near + reach) / 2, reach].map((x) => beside(k, d, side * x));
    const y = top(d);
    const low = k.afloat(d, edge).base.y - 1.5;
    return { ground: places[0].base.y, low, points: places.map(({ base }) => new T.Vector3(base.x, y, base.z)) };
  };
  let last = row(0);
  const drop = (p: Point, y: number) => new T.Vector3(p.x, y, p.z);
  const face = (a: Point, b: Point, low: number) => {
    // Courses of stone, darker towards the water.
    const levels = [a.y, a.y - 1.2, a.y - 2.4, a.y - 3.6, low];
    for (let n = 1; n < levels.length; n++) k.quad(wall, drop(a, levels[n - 1]), drop(b, levels[n - 1]), drop(b, levels[n]), drop(a, levels[n]), [1.05, 0.92, 1, 0.62][n - 1]);
  };
  face(last.points[0], last.points[2], last.low);
  for (let i = 1; i <= rows; i++) {
    const next = row(i);
    for (let n = 0; n < 2; n++) k.quad(paving, last.points[n], last.points[n + 1], next.points[n + 1], next.points[n], 0.95 + ((i * 3 + n) % 4) * 0.025);
    k.quad(cap, last.points[0], next.points[0], drop(next.points[0], next.ground - 0.3), drop(last.points[0], last.ground - 0.3));
    face(last.points[2], next.points[2], next.low);
    link(k, last.points[2], next.points[2], 0.5, cap);
    last = next;
  }
  face(last.points[0], last.points[2], last.low);
  /** Standing on the quay. */
  return (along: number, x: number, turn = 0) => {
    const f = beside(k, along, side * x, turn);
    f.base.y = top(along);
    return f;
  };
}

export type House = {
  w: number; h: number; depth?: number; wall: string; roof: string; trim?: string; storeys?: number; columns?: number;
  shape?: 'eaves' | 'hip' | 'gable' | 'flat'; pitch?: number; glass?: string; shutters?: string; balconies?: boolean; shop?: string; door?: string; base?: string;
  /** How many of the windows are lit, from 0 to 1. */
  lit?: number; ends?: boolean; dormers?: number; chimney?: boolean; panes?: { w?: number; h?: number };
};
/** A town house whose front stands at x = 0 of its frame and which reaches back from the road. */
export function townhouse(k: Kit, f: Frame, o: House) {
  const { w, h, depth = 9, wall, roof, trim = CHALK, storeys = 3, columns = 3, shape = 'eaves', pitch = 0.32, glass, shutters, balconies, shop, door = '#3f4a45', base = '#a99a86', lit = 0, ends = true, dormers = 0, chimney = true, panes = {} } = o;
  const storey = (h - 0.5) / storeys, face = front(f), side = end(shift(f, depth / 2, 0, 0), w / 2), upper = { w: panes.w ?? 0.9, h: panes.h ?? storey * 0.52 };
  k.box(f, depth / 2, -5, 0, depth, 5 + h, w, wall);
  k.box(f, depth / 2, -5, 0, depth + 0.16, 5.7, w + 0.04, base);
  k.box(f, depth / 2, storey + 0.1, 0, depth + 0.14, 0.16, w + 0.02, trim);
  k.box(f, depth / 2, h - 0.3, 0, depth + 0.5, 0.35, w + 0.06, trim);
  for (const v of [-1, 1]) k.box(face, v * (w / 2 - 0.16), 0.7, 0.02, 0.3, h - 0.9, 0.14, trim);
  const isLit = lit ? () => k.random() < lit : undefined;
  windows(k, face, { columns, rows: storeys - 1, span: w - 0.7, y: storey + storey * 0.26, storey, ...upper, frame: trim, glass, shutters, lit: isLit });
  if (ends) windows(k, side, { columns: 2, rows: storeys, span: depth * 0.9, y: storey * 0.3, storey, ...upper, frame: trim, glass, lit: isLit });
  if (balconies) for (let row = 1; row < storeys; row++) for (let i = 0; i < columns; i++) balcony(k, face, ((i + 0.5) / columns - 0.5) * (w - 0.7), storey * (row + 0.24), Math.min(1.7, w / columns - 0.35), 0.6);
  // The ground floor: a shop window or plain windows, and a door.
  const doorway = -w / 2 + 1.25;
  k.box(face, doorway, 0, 0.02, 1.3, storey * 0.82, 0.16, trim);
  panel(k, face, doorway, 0, 0.13, 0.98, storey * 0.74, door);
  if (shop) {
    k.box(face, 0.9, 0.3, 0.02, w - 3, storey * 0.72, 0.2, INK);
    const pane = () => panel(k, face, 0.9, 0.75, 0.15, w - 3.4, storey * 0.5, lit ? '#ffcb86' : '#6f8d92');
    if (lit) k.glow(pane);
    else pane();
    for (let i = 1; i < 4; i++) panel(k, face, 0.9 - (w - 3.4) / 2 + (i * (w - 3.4)) / 4, 0.75, 0.19, 0.07, storey * 0.5, INK);
    k.poly(face, shop, [[0.9 - (w - 2.8) / 2, storey * 0.88, 0.12], [0.9 + (w - 2.8) / 2, storey * 0.88, 0.12], [0.9 + (w - 2.8) / 2, storey * 0.68, 1.25], [0.9 - (w - 2.8) / 2, storey * 0.68, 1.25]]);
    k.box(face, 0.9, storey * 0.68 - 0.2, 1.25, w - 2.8, 0.2, 0.03, shop, 0.85);
  } else windows(k, face, { columns: Math.max(1, columns - 1), rows: 1, span: w - 2.6, y: storey * 0.3, storey, ...upper, frame: trim, glass, lit: isLit });
  const rise = (shape === 'gable' ? w : depth) * pitch;
  if (shape === 'eaves') k.roof(f, depth / 2, h, 0, depth + 0.6, rise, w * 0.98, roof, wall, 'z');
  if (shape === 'gable') k.roof(f, depth / 2, h, 0, depth + 0.4, rise, w, roof, wall, 'x');
  if (shape === 'hip') hip(k, f, depth / 2, h, 0, depth + 0.7, rise, w + 0.3, roof);
  if (shape === 'flat') {
    k.box(f, depth / 2, h, 0, depth, 0.7, w, wall, 0.96);
    k.box(f, depth / 2, h + 0.7, 0, depth + 0.2, 0.14, w + 0.04, trim);
  }
  for (let i = 0; i < dormers; i++) {
    const z = ((i + 0.5) / dormers - 0.5) * w * 0.86, x = depth * 0.2;
    k.box(f, x, h + rise * 0.18, z, 1.5, 1.35, 1.25, trim);
    panel(k, front(f, x - 0.75), z, h + rise * 0.18 + 0.2, 0.05, 0.75, 0.95, '#54737c');
    k.roof(f, x + 0.1, h + rise * 0.18 + 1.35, z, 1.9, 0.6, 1.5, roof, trim, 'x');
  }
  if (chimney) {
    k.box(f, depth * 0.62, h, w * 0.3, 0.8, rise + 0.9, 1.1, wall, 0.9);
    k.box(f, depth * 0.62, h + rise + 0.9, w * 0.3, 1, 0.16, 1.3, base);
  }
}
/** Attached houses in a row that bends with the road. `make` gives each house, from its number. */
export function terrace(k: Kit, from: number, to: number, x: number, make: (i: number) => House) {
  for (let i = 0, d = from; d < to; i++) {
    const o = make(i);
    // On the outside of a bend the fronts must overlap a little to stay attached.
    townhouse(k, beside(k, d + o.w / 2, x), { ends: d === from || i % 2 === 0, ...o, w: o.w + 0.4 });
    d += o.w;
  }
}
/** Small simple houses climbing a hillside in the distance. */
export function hillside(k: Kit, from: number, to: number, side: 1 | -1, near: number, far: number, walls: readonly string[], roofs: readonly string[], o: { rows?: number; flat?: boolean; glass?: string } = {}) {
  const { rows = 4, flat, glass = '#6c7f84' } = o;
  for (let row = 0; row < rows; row++) for (let d = from + k.random() * 4; d < to; d += 7 + k.random() * 7) {
    const f = beside(k, d, side * (near + ((far - near) * (row + k.random() * 0.5)) / rows), (k.random() - 0.5) * 0.7);
    const w = 6 + k.random() * 3.5, depth = 6 + k.random() * 2, h = 4.5 + k.random() * 4.5, wall = pick(k, walls), tint = pick(k, roofs);
    k.box(f, depth / 2, -5, 0, depth, h + 5, w, wall);
    if (flat) k.box(f, depth / 2, h, 0, depth + 0.2, 0.5, w + 0.2, wall, 0.92);
    else k.roof(f, depth / 2, h, 0, depth + 0.5, 2, w + 0.2, tint, wall, k.random() < 0.7 ? 'z' : 'x');
    for (let y = 1.1; y < h - 1.6; y += 2.7) for (const u of [-0.28, 0.02, 0.3]) {
      panel(k, front(f), u * w, y, 0.07, 0.95, 1.5, glass);
      if (u) panel(k, end(f, w / 2), depth / 2 + u * depth, y, 0.07, 0.9, 1.5, glass);
    }
  }
}

export function plant(k: Kit, along: number, x: number, kind: TreeKind, h: number, tint = k.random()) {
  tree(k.face, beside(k, along, x).base.clone(), kind, h, Math.abs(x), tint);
}
/** A fan palm or, with `date`, a taller palm with drooping fronds. */
export function palm(k: Shapes, f: Frame, h: number, o: { date?: boolean; lean?: number } = {}) {
  const { date, lean = 0.6 } = o, rings = 7;
  const trunk = (i: number): Corner => [lean * (i / rings) ** 2, (h * i) / rings - (i ? 0 : 0.5), 0];
  for (let i = 0; i < rings; i++) k.beam(f, trunk(i), trunk(i + 1), 0.52 - i * 0.03, i % 2 ? '#7c6148' : '#8d7053', 0.42 - i * 0.03);
  const fronds = date ? 13 : 11, reach = date ? 3.6 : 2.3;
  for (let i = 0; i < fronds; i++) {
    const a = (i * 2 * PI) / fronds, high = i % 3, c = cos(a), s = sin(a), tint = ['#5f7f4c', '#4b7050', '#789456'][high];
    const point = (r: number, across: number): Corner => {
      const t = r / reach;
      return [lean + c * r - s * across, h + (0.5 + high * 0.55) * Math.sin(t * PI * 0.62) - (date ? 2.1 : 1.1) * t ** 2, s * r + c * across];
    };
    const joints = [0, 0.35, 0.7, 1].map((t) => t * reach), wide = [0.08, 0.42, 0.36, 0.02];
    for (let n = 1; n < joints.length; n++) for (const v of [-1, 1]) {
      const droop = (at: Corner): Corner => [at[0], at[1] - 0.18, at[2]];
      k.poly(f, tint, [point(joints[n - 1], 0), point(joints[n], 0), droop(point(joints[n], v * wide[n])), droop(point(joints[n - 1], v * wide[n - 1]))], v < 0 ? 1.08 : 0.86);
    }
  }
}
export function pot(k: Shapes, f: Frame, x: number, z: number, o: { h?: number; clay?: string; leaf?: string; ball?: boolean } = {}) {
  const { h = 1.1, clay = '#b5613f', leaf = '#4f7a4b', ball } = o;
  k.pillar(f, x, 0, z, 0.32, 0.62, clay, 0.46, 8);
  k.pillar(f, x, 0.55, z, 0.52, 0.12, clay, 0.52, 8);
  if (ball) k.beam(f, [x, 0.6, z], [x, h, z], 0.09, '#6b4d3a');
  k.ball(f, x, h + (ball ? 0.4 : 0), z, 0.55, leaf, ball ? 0.55 : 0.6, 7, 4);
}
export function bollard(k: Shapes, f: Frame, x = 0, z = 0, tint = IRON) {
  k.pillar(f, x, -0.2, z, 0.2, 0.75, tint, 0.15, 7);
  k.ball(f, x, 0.62, z, 0.21, tint, 0.17, 7, 3);
}
/** A cast-iron street lamp with one or two lanterns. */
export function lamp(k: Shapes, f: Frame, o: { h?: number; arms?: 1 | 2; tint?: string; lit?: boolean } = {}) {
  const { h = 4.6, arms = 1, tint = IRON, lit = true } = o;
  k.pillar(f, 0, -0.3, 0, 0.24, 0.9, tint, 0.17, 8);
  k.pillar(f, 0, 0.6, 0, 0.09, h - 0.6, tint, 0.06, 6);
  for (const v of arms === 2 ? [-0.7, 0.7] : [0]) {
    if (v) { k.beam(f, [0, h - 0.7, 0], [0, h - 0.1, v], 0.07, tint); k.beam(f, [0, h - 0.1, v], [0, h + 0.05, v], 0.1, tint); }
    k.pillar(f, 0, h, v, 0.13, 0.5, '#f4dfb0', 0.21, 6);
    if (lit) k.glow(() => k.pillar(f, 0, h + 0.05, v, 0.09, 0.36, '#ffdc94', 0.14, 5));
    k.pillar(f, 0, h + 0.5, v, 0.27, 0.24, tint, 0.04, 6);
  }
}
export function bench(k: Shapes, f: Frame, tint = '#9a6b46', legs = IRON) {
  for (const z of [-0.75, 0.75]) { k.box(f, 0.05, -0.2, z, 0.5, 0.62, 0.08, legs); k.box(f, 0.3, 0.4, z, 0.06, 0.55, 0.06, legs); }
  for (const x of [-0.16, 0, 0.16]) k.box(f, x, 0.43, 0, 0.12, 0.05, 1.9, tint);
  for (const y of [0.6, 0.78]) k.box(f, 0.3, y, 0, 0.05, 0.12, 1.9, tint);
}
export function stoneSeat(k: Shapes, f: Frame, tint = '#e3d3b6') {
  for (const z of [-0.7, 0.7]) k.box(f, 0, -0.2, z, 0.42, 0.6, 0.26, tint, 0.88);
  k.box(f, 0, 0.4, 0, 0.6, 0.16, 2.1, tint);
}
/** A round café table with two bent-wood chairs. */
export function cafeTable(k: Shapes, f: Frame, x: number, z: number, top = '#efe2c9', chair = '#6e4430') {
  k.pillar(f, x, 0, z, 0.24, 0.05, IRON, 0.24, 7);
  k.pillar(f, x, 0, z, 0.04, 0.72, IRON, 0.04, 5);
  k.pillar(f, x, 0.72, z, 0.4, 0.05, top, 0.4, 10);
  for (const v of [-1, 1]) {
    const at = z + v * 0.78;
    k.box(f, x, 0.43, at, 0.42, 0.05, 0.42, chair);
    for (const u of [-0.17, 0.17]) for (const w of [-0.17, 0.17]) k.box(f, x + u, 0, at + w, 0.04, 0.44, 0.04, chair, 0.85);
    for (const u of [-0.17, 0.17]) k.box(f, x + u, 0.44, at + v * 0.2, 0.04, 0.5, 0.04, chair);
    k.box(f, x, 0.8, at + v * 0.2, 0.4, 0.14, 0.04, chair);
  }
}
const COATS = ['#355468', '#8f4a3b', '#d9c7a3', '#5e6b57', '#2f3a45', '#b98a4d'];
/** Someone going about their day, looking along the road or towards it. */
export function passer(k: Kit, f: Frame, turn = k.random() * 6, scale = 0.96 + k.random() * 0.1) {
  person(k, shift(f, 0, 0, 0, turn), 0, 0, { top: pick(k, COATS), legs: pick(k, ['#2c3448', '#5a5048', '#77654f']), skin: pick(k, ['#e0a37e', '#c58a62', '#8d5a3f', '#efc5a2']), hair: pick(k, ['#3a2a28', '#1f1c22', '#7a4f33']), scale });
}
export function crate(k: Shapes, f: Frame, x: number, y: number, z: number, w: number, h: number, depth: number, tint = '#a5784f') {
  k.box(f, x, y, z, w, h, depth, tint, 0.8);
  for (let i = 0; i < 3; i++) k.box(f, x, y + (i * h) / 3 + 0.02, z, w + 0.05, h / 3 - 0.06, depth + 0.05, tint, 0.96 + i * 0.05);
}
/** A wheel standing upright, its axle across the road. */
export function tyre(k: Shapes, f: Frame, x: number, y: number, z: number, r: number, hub = '#b9b2a4') {
  const lying: Frame = (u, up, v) => f(x + up, y + v, z + u);
  k.pillar(lying, 0, -0.12, 0, r, 0.24, '#2a2c30', r, 10);
  k.pillar(lying, 0, -0.14, 0, r * 0.55, 0.28, hub, r * 0.55, 8);
}

/** Rides the swell: a slow heave and a slight roll. */
export function floating(k: Kit, f: Place, build: (shapes: Shapes, frame: Frame) => void, o: { advance?: number; heel?: number } = {}) {
  const { advance = 0, heel = 0.02 } = o, phase = k.random() * 6;
  k.moving(f, build, (object, seconds, gap) => {
    object.position.y = 0.11 * sin((seconds * 2 * PI) / 5 + phase);
    object.position.z = -advance * cue(gap);
    object.rotation.z = heel * sin(seconds * 0.9 + phase);
  });
}
/** The same scenery for each stretch of an area, in pieces no longer than 100 m. */
export function stretches(name: string, from: number, to: number, build: (k: Kit, from: number, to: number, metre: number) => void, o: { clear?: readonly [number, number] } = {}): Sight[] {
  const count = Math.ceil((to - from) / 100), length = (to - from) / count;
  return Array.from({ length: count }, (_, i) => {
    const at = from + (i + 0.5) * length;
    return { name: `${name} ${i + 1}`, at, clear: o.clear && [[-length / 2, length / 2, ...o.clear] as const], build: (k: Kit) => build(k, -length / 2, length / 2, at) };
  });
}
