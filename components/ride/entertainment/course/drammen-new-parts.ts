import { ShapeUtils, Vector2 } from 'three';
import type { Frame, Shapes } from './kit';
import type { Outline } from './drammen-new-outlines';

/** Walls, roofs, windows and bridge decks that follow measured outlines and lines. */
type Spot = [number, number, number];

/** The outline moved outwards by `d` metres (inwards when negative), with sharp corners. */
export function grow(outline: Outline, d: number): Outline {
  return outline.map(([x, z], i) => {
    const [px, pz] = outline[(i + outline.length - 1) % outline.length], [qx, qz] = outline[(i + 1) % outline.length];
    const a = Math.hypot(x - px, z - pz) || 1, b = Math.hypot(qx - x, qz - z) || 1;
    const mx = (z - pz) / a, mz = (px - x) / a, nx = (qz - z) / b, nz = (x - qx) / b;
    const scale = d / Math.max(0.35, 1 + mx * nx + mz * nz);
    return [x + (mx + nx) * scale, z + (mz + nz) * scale] as const;
  });
}
/** The same outline shrunk towards its middle: the set-back storey on a roof. */
export function inner(outline: Outline, keep: number): Outline {
  const x = outline.reduce((sum, p) => sum + p[0], 0) / outline.length, z = outline.reduce((sum, p) => sum + p[1], 0) / outline.length;
  return outline.map((p) => [x + (p[0] - x) * keep, z + (p[1] - z) * keep] as const);
}
export function lid(k: Shapes, f: Frame, outline: Outline, y: number, tint: string, shade = 1) {
  const corners = outline.map(([x, z]) => new Vector2(x, z));
  for (const [a, b, c] of ShapeUtils.triangulateShape(corners, [])) {
    k.face(tint, shade, ...[a, b, c].map((i) => f(corners[i].x, y, corners[i].y)));
  }
}
export function walls(k: Shapes, f: Frame, outline: Outline, from: number, to: number, tint: string) {
  outline.forEach(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length];
    k.quad(tint, f(x, from, z), f(u, from, v), f(u, to, v), f(x, to, z));
  });
}
export function block(k: Shapes, f: Frame, outline: Outline, from: number, to: number, tint: string, top = '#74787a') {
  walls(k, f, outline, from, to, tint);
  lid(k, f, outline, to, top);
}
/** A belt or a cornice standing `out` metres proud of the wall. */
export function belt(k: Shapes, f: Frame, outline: Outline, y: number, h: number, tint: string, out = 0.12) {
  const ring = grow(outline, out);
  walls(k, f, ring, y, y + h, tint);
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], a = outline[i], b = outline[(i + 1) % outline.length];
    for (const up of [y, y + h]) k.quad(tint, f(p[0], up, p[1]), f(q[0], up, q[1]), f(b[0], up, b[1]), f(a[0], up, a[1]));
  });
}
export type Row = { y: number; h: number };
export const rows = (first: number, storey: number, count: number, h: number): Row[] => Array.from({ length: count }, (_, i) => ({ y: first + i * storey, h }));
/** A flat panel on the wall between two corners, from `a` to `b` metres along it. */
export function panel(k: Shapes, f: Frame, from: Outline[number], to: Outline[number], a: number, b: number, row: Row, tint: string, out = 0.08, shade = 1) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), ux = (to[0] - from[0]) / long, uz = (to[1] - from[1]) / long;
  const p = (s: number, y: number) => f(from[0] + ux * s + uz * out, y, from[1] + uz * s - ux * out);
  k.quad(tint, p(a, row.y), p(b, row.y), p(b, row.y + row.h), p(a, row.y + row.h), shade);
}
/** Rows of windows on every wall longer than `least`, or only on the walls in `only`. */
export function windows(k: Shapes, f: Frame, outline: Outline, o: { rows: readonly Row[]; bay: number; w: number; tint?: string; other?: string; least?: number; out?: number; only?: readonly number[]; stagger?: number }) {
  const { bay, w, tint = '#50697a', least = 3, out = 0.08, stagger = 0 } = o;
  outline.forEach((from, i) => {
    const to = outline[(i + 1) % outline.length], long = Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (long < least || (o.only && !o.only.includes(i))) return;
    const n = Math.max(1, Math.round(long / bay)), step = long / n, half = Math.min(w, step) / 2;
    o.rows.forEach((row, r) => {
      const slide = stagger * step * (r % 2 ? 0.5 : -0.5);
      for (let j = 0; j < n; j++) {
        const s = Math.min(long - half, Math.max(half, (j + 0.5) * step + slide));
        panel(k, f, from, to, s - half, s + half, row, o.other && (i * 5 + r * 7 + j * 3) % 4 === 0 ? o.other : tint, out, 0.94 + ((j + r) % 3) * 0.05);
      }
    });
  });
}
/** A rectangle, turned so that its long side points to `turn` radians from east towards south. */
export function rect(x: number, z: number, w: number, depth: number, turn = 0): Outline {
  const c = Math.cos(turn), s = Math.sin(turn);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * w * c - b * depth * s) / 2, z + (a * w * s + b * depth * c) / 2] as const);
}

type Line = ReadonlyArray<readonly number[]>;
type Along = number | ((i: number) => number);
const value = (a: Along, i: number) => (typeof a === 'number' ? a : a(i));

/** A line of points (x, z, height, ...) to build a deck along; `u` is metres to the right of travel. */
export function track(line: Line, from?: readonly [number, number]) {
  const xs = line.map((p) => p[0]), zs = line.map((p) => p[1]);
  const middle = from ?? [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2] as const;
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]));
  const side = line.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(line.length - 1, i + 1), dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz);
    return [-dz / l, dx / l];
  });
  /** At point `i`, with `y` measured from the height of the line. */
  const at = (i: number, u: number, y: number): Spot => [xs[i] - middle[0] + side[i][0] * u, line[i][2] + y, zs[i] - middle[1] + side[i][1] * u];
  const index = (s: number) => {
    let i = 0;
    while (i < far.length - 2 && far[i + 1] < s) i++;
    return i + (s - far[i]) / (far[i + 1] - far[i]);
  };
  /** The same `s` metres along it. */
  const spot = (s: number, u: number, y: number): Spot => {
    const i = index(s), j = Math.floor(i), a = at(j, u, y), b = at(Math.min(j + 1, line.length - 1), u, y);
    return a.map((v, n) => v + (b[n] - v) * (i - j)) as Spot;
  };
  return {
    line, middle, at, spot, length: far[far.length - 1], far,
    height: (s: number) => spot(s, 0, 0)[1],
    ground: (s: number) => line[Math.round(Math.min(line.length - 1, Math.max(0, index(s))))][3] ?? 0,
    edge: (s: number, column: number) => line[Math.round(Math.min(line.length - 1, Math.max(0, index(s))))][column],
    reach: Math.max(...line.map((_, i) => Math.hypot(xs[i] - middle[0], zs[i] - middle[1]))) + 14,
  };
}
export type Track = ReturnType<typeof track>;

/** A ribbon between two lines beside the track. Give the corners across it to fold a whole deck. */
export function ribbon(k: Shapes, f: Frame, t: Track, tint: string, across: ReadonlyArray<readonly [Along, Along]>, shade = 1) {
  for (let i = 0; i + 1 < t.line.length; i++) for (let n = 0; n + 1 < across.length; n++) {
    const p = (j: number, m: number) => f(...t.at(j, value(across[m][0], j), value(across[m][1], j)));
    k.quad(tint, p(i, n), p(i + 1, n), p(i + 1, n + 1), p(i, n + 1), shade);
  }
}
/** Posts with rails between them, seen through from the road. With `bend` the top rail runs down into the ground at both ends. */
export function railing(k: Shapes, f: Frame, t: Track, u: (i: number) => number, tint: string, o: { base?: number; h?: number; rails?: readonly number[]; gap?: number; bend?: boolean } = {}) {
  const { base = 0.1, h = 1.1, rails = [0.4, 0.75], gap = 3, bend } = o;
  ribbon(k, f, t, tint, [[(i) => u(i) - 0.05, base + h], [(i) => u(i) + 0.05, base + h]]);
  for (const y of [...rails, h - 0.08]) ribbon(k, f, t, tint, [[u, base + y], [u, base + y + 0.07]]);
  for (let s = gap / 2; s < t.length; s += gap) {
    const edge = u(Math.round((s / t.length) * (t.line.length - 1)));
    k.beam(f, t.spot(s, edge, base - 0.1), t.spot(s, edge, base + h), 0.08, tint);
  }
  if (!bend) return;
  for (const [end, next] of [[0, 1], [t.line.length - 1, t.line.length - 2]]) {
    const [x, y, z] = t.at(end, u(end), base + h), [a, , b] = t.at(next, u(end), 0), out = 1.5 / Math.hypot(x - a, z - b);
    k.beam(f, [x, y, z], [x + (x - a) * out, y - h - 0.5, z + (z - b) * out], 0.1, tint);
  }
}
/** A slim street lamp whose head reaches towards the road. */
export function lamp(k: Shapes, f: Frame, t: Track, s: number, u: number, h: number, reach: number, tint = '#8d9599') {
  k.beam(f, t.spot(s, u, 0), t.spot(s, u, h), 0.16, tint, 0.1);
  k.beam(f, t.spot(s, u, h - 0.1), t.spot(s, u + reach, h + 0.15), 0.09, tint);
  k.beam(f, t.spot(s, u + reach, h + 0.1), t.spot(s, u + reach * 1.5, h + 0.18), 0.2, '#e9ecea');
}

/** Capitals on a wall, five dots high and three wide, read line by line from the top. */
const DOTS: Record<string, string> = {
  A: '010101111101101', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', H: '101101111101101', I: '010010010010010',
  L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '111101101101111', P: '110101110100100', R: '110101110101101', S: '011100010001110',
  T: '111010010010010', U: '101101101101111', Y: '101101010010010', ' ': '000000000000000',
};
/** Plain letters `h` metres high, centred on the wall between two corners and readable from outside. */
export function lettering(k: Shapes, f: Frame, from: Outline[number], to: Outline[number], y: number, h: number, text: string, tint: string) {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]), dot = h / 5, start = long / 2 + (text.length * 4 - 1) * dot / 2;
  [...text].forEach((letter, n) => {
    for (let line = 0; line < 5; line++) for (let c = 0; c < 3; c++) {
      if (DOTS[letter][line * 3 + c] !== '1') continue;
      let end = c;
      while (end < 2 && DOTS[letter][line * 3 + end + 1] === '1') end++;
      const s = start - (n * 4 + c) * dot;
      panel(k, f, from, to, s - (end - c + 1) * dot, s, { y: y + (4 - line) * dot, h: dot * 1.02 }, tint, 0.16);
      c = end;
    }
  });
}
