import { ShapeUtils, Vector2 } from 'three';
import type { Frame, Shapes } from './kit';
import type { Landmark } from './town-landmark';

type Spot = readonly [u: number, v: number];
/** Which walls: their numbers, or all, the long ones or the short ones. */
type On = number | readonly number[] | 'all' | 'long' | 'short';
/** Metres along a wall, from its left end as seen from outside. */
type Stretch = { from?: number; to?: number };

type Windows = Stretch & {
  on: On;
  /** Height of the lower edge of each row. */
  y: number | readonly number[];
  w: number;
  h: number;
  /** Metres from one middle to the next, or the middles themselves. Without either: one in the middle. */
  every?: number;
  at?: readonly number[];
  /** Panes across and up. */
  panes?: readonly [number, number];
  shape?: 'square' | 'arch' | 'round';
  glass?: string;
  frame?: string;
};
type Roof = {
  form: 'flat' | 'gable' | 'hip' | 'spire' | 'shed' | 'none';
  /** Height of the highest point. */
  top?: number;
  colour?: string;
  /** The direction in the plan that the ridge runs in. Left out: the longer one. */
  ridge?: 'u' | 'v';
  /** For a shed roof: the wall under its high side. */
  high?: number;
  over?: number;
  /** For a spire: how far a wider foot stands out below the steep part. */
  flare?: number;
  edge?: string;
};
type Part = {
  /** Corners in metres in the building's own directions: u along it, v across it. */
  outline?: readonly Spot[];
  /** Or a box around a middle: u, v, length along u, length along v. */
  box?: readonly [number, number, number, number];
  /** Or a round or many-sided tower: u, v, radius, sides. */
  round?: readonly [number, number, number, number];
  /** Where it starts. Left out, it stands in the ground. */
  from?: number;
  to: number;
  wall: string;
  roof?: Roof;
  plinth?: { h: number; colour: string };
  corners?: string;
  boards?: 'upright' | 'lying' | 'logs';
  bands?: ReadonlyArray<{ on?: On; y: number; h: number; colour: string }>;
  fields?: ReadonlyArray<Stretch & { on: On; y: number; h: number; colour: string }>;
  windows?: readonly Windows[];
  doors?: ReadonlyArray<{ on: On; at?: number; y?: number; w: number; h: number; colour: string; frame?: string; arch?: boolean }>;
  signs?: ReadonlyArray<{ on: On; at?: number; y: number; h: number; text: string; colour: string }>;
  clocks?: ReadonlyArray<{ on: On; at?: number; y: number; r: number; face?: string; hands?: string }>;
};
type Extra =
  | { kind: 'box'; at: Spot; y: number; size: readonly [number, number, number]; colour: string }
  | { kind: 'post'; at: Spot; y?: number; h: number; r: number; top?: number; sides?: number; colour: string }
  | { kind: 'ball'; at: Spot; y: number; r: number; colour: string }
  | { kind: 'beam'; from: readonly [number, number, number]; to: readonly [number, number, number]; thick: number; colour: string }
  | { kind: 'cross'; at: Spot; y: number; h: number; colour: string }
  | { kind: 'flag'; at: Spot; h: number }
  | { kind: 'steps'; at: Spot; size: readonly [number, number]; h: number; count: number; down: 'u+' | 'u-' | 'v+' | 'v-'; colour: string };

/** A building described in words and numbers: the measured outline and heights, and what photographs show. */
export type Sheet = {
  id: number;
  name: string;
  /** Metres east and south of the map's origin. */
  at: Spot;
  base: number;
  /** Degrees from east towards south that the building's own u direction points to. */
  turn: number;
  replaces: readonly number[];
  parts: readonly Part[];
  extras?: readonly Extra[];
};

const GLASS = '#34424e', FRAME = '#f2efe6', ROOF = '#4a4d52';

export function corners({ outline, box, round }: Part): readonly Spot[] {
  if (outline) return outline;
  if (box) {
    const [u, v, l, w] = box;
    return [[u - l / 2, v - w / 2], [u + l / 2, v - w / 2], [u + l / 2, v + w / 2], [u - l / 2, v + w / 2]];
  }
  const [u, v, r, sides] = round!;
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * 2 * Math.PI;
    return [u + Math.cos(a) * r, v + Math.sin(a) * r] as const;
  });
}

type Wall = { index: number; length: number; at: (s: number, y: number, out: number) => readonly [number, number, number] };
/** The walls of an outline. On each, `s` runs from its left end as seen from outside. */
export function wallsOf(ring: readonly Spot[]): Wall[] {
  const area = ring.reduce((sum, [u, v], i) => {
    const [p, q] = ring[(i + 1) % ring.length];
    return sum + u * q - p * v;
  }, 0);
  return ring.map((a, index) => {
    const b = ring[(index + 1) % ring.length];
    // Seen from outside, a ring that runs east to south passes from right to left.
    const [left, right] = area > 0 ? [b, a] : [a, b];
    const length = Math.hypot(right[0] - left[0], right[1] - left[1]) || 1e-6;
    const du = (right[0] - left[0]) / length, dv = (right[1] - left[1]) / length;
    return { index, length, at: (s, y, out) => [left[0] + du * s - dv * out, y, left[1] + dv * s + du * out] };
  });
}

export function chosen(on: On, walls: readonly Wall[]): Wall[] {
  if (on === 'all') return [...walls];
  if (typeof on === 'number') return walls.filter(({ index }) => index === on);
  if (typeof on !== 'string') return walls.filter(({ index }) => on.includes(index));
  const most = Math.max(...walls.map(({ length }) => length)), least = Math.min(...walls.map(({ length }) => length));
  return walls.filter(({ length }) => (on === 'long') === (length - least > (most - least) / 2 || most - least < 0.5));
}

/** Middles along a wall. */
export function middles({ every, at, from = 0, to, w }: Stretch & { every?: number; at?: readonly number[]; w: number }, length: number): readonly number[] {
  if (at) return at;
  const end = to ?? length, room = end - from;
  if (!every) return [from + room / 2];
  const count = Math.max(1, Math.floor((room - w) / every + 0.35) + 1), gap = room / count;
  return Array.from({ length: count }, (_, i) => from + gap * (i + 0.5));
}

/** Which walls of a four-cornered part the ridge follows: 0 for the first and third, 1 for the others. */
function ridgeOf(ring: readonly Spot[], ridge?: Roof['ridge']) {
  const [first, second] = [0, 1].map((i) => [ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]]);
  if (!ridge) return Number(Math.hypot(...first) < Math.hypot(...second));
  return Number(Math.abs(first[0]) >= Math.abs(first[1]) !== (ridge === 'u'));
}

/** Letters, seven dots high and five wide, one number for each line from the top. */
const LETTERS: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30], E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 14], H: [17, 17, 17, 31, 17, 17, 17], I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31], M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4], U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17], Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  Æ: [15, 20, 20, 31, 20, 20, 23], Ø: [15, 19, 19, 21, 25, 25, 30], Å: [4, 0, 14, 17, 31, 17, 17], ' ': [0, 0, 0, 0, 0, 0, 0], '-': [0, 0, 0, 14, 0, 0, 0], '.': [0, 0, 0, 0, 0, 0, 4],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [30, 1, 1, 14, 1, 1, 30], 4: [2, 6, 10, 18, 31, 2, 2],
  5: [31, 16, 30, 1, 1, 17, 14], 6: [14, 16, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8], 8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 1, 14],
};
export const canWrite = (text: string) => [...text.toUpperCase()].every((letter) => letter in LETTERS);

function build(k: Shapes, f: Frame, part: Part) {
  const { wall, to, from = -3, roof = { form: 'flat' } as Roof } = part;
  const ring = corners(part), walls = wallsOf(ring), tint = roof.colour ?? ROOF, edge = roof.edge ?? FRAME, over = roof.over ?? 0.4, top = roof.top ?? to;
  const p = (spot: Spot, y: number) => f(spot[0], y, spot[1]);
  const ridge = ring.length === 4 ? ridgeOf(ring, roof.ridge) : 0;
  /** Height of the wall `s` metres along it: more than `to` in a gable or under a shed roof. */
  function height({ index, length }: Wall, s: number) {
    if (roof.form === 'gable' && ring.length === 4 && index % 2 !== ridge) return top - ((top - to) * Math.abs(s - length / 2)) / (length / 2);
    if (roof.form === 'shed' && roof.high !== undefined && ring.length === 4) {
      if (index === roof.high) return top;
      if (index % 2 === roof.high % 2) return to;
      const here = walls[index].at(s, 0, 0), high = walls[roof.high], [a, b] = [high.at(0, 0, 0), high.at(high.length, 0, 0)];
      const away = Math.abs((b[2] - a[2]) * (here[0] - a[0]) - (b[0] - a[0]) * (here[2] - a[2])) / high.length;
      return top - ((top - to) * away) / length;
    }
    return to;
  }
  /** A flat piece on a wall. What would stick out over the top of the wall is left away. */
  function pane(w: Wall, a: number, b: number, y: number, h: number, colour: string, out: number, shade = 1) {
    const [s, e] = [Math.max(0, a), Math.min(w.length, b)];
    if (e - s < 0.02) return;
    const cap = (at: number) => Math.min(y + h, height(w, at) - 0.02), [l, r] = [cap(s), cap(e)], mid = height(w, w.length / 2) > to + 0.1 && s < w.length / 2 && e > w.length / 2 ? cap(w.length / 2) : undefined;
    if (Math.max(l, r, mid ?? 0) <= y) return;
    const q = (at: number, up: number) => f(...w.at(at, Math.max(y, up), out));
    if (mid === undefined) k.quad(colour, q(s, y), q(e, y), q(e, r), q(s, l), shade);
    else {
      k.quad(colour, q(s, y), q(w.length / 2, y), q(w.length / 2, mid), q(s, l), shade);
      k.quad(colour, q(w.length / 2, y), q(e, y), q(e, r), q(w.length / 2, mid), shade);
    }
  }
  const fits = (w: Wall, a: number, b: number, up: number) => a >= -0.05 && b <= w.length + 0.05 && up <= Math.min(height(w, a), height(w, b)) + 0.05;
  /** A piece with a round top, or a whole circle. */
  function curved(w: Wall, middle: number, y: number, wide: number, h: number, shape: 'arch' | 'round', colour: string, out: number) {
    const r = wide / 2, up = shape === 'arch' ? y + h - r : y + r, count = shape === 'arch' ? 6 : 12, sweep = shape === 'arch' ? Math.PI : 2 * Math.PI;
    if (shape === 'arch' && up > y) k.quad(colour, f(...w.at(middle - r, y, out)), f(...w.at(middle + r, y, out)), f(...w.at(middle + r, up, out)), f(...w.at(middle - r, up, out)));
    const at = (i: number) => f(...w.at(middle + Math.cos((i / count) * sweep) * r, up + Math.sin((i / count) * sweep) * r, out));
    for (let i = 0; i < count; i++) k.face(colour, 1, f(...w.at(middle, up, out)), at(i), at(i + 1));
  }

  for (const w of walls) {
    const stops = height(w, w.length / 2) > to + 0.01 && roof.form === 'gable' ? [0, w.length / 2, w.length] : [0, w.length];
    for (let i = 1; i < stops.length; i++) {
      const [a, b] = [stops[i - 1], stops[i]];
      k.quad(wall, f(...w.at(a, from, 0)), f(...w.at(b, from, 0)), f(...w.at(b, height(w, b), 0)), f(...w.at(a, height(w, a), 0)));
    }
    if (part.boards) {
      const gap = part.boards === 'logs' ? 0.32 : 0.45, thin = part.boards === 'logs' ? 0.07 : 0.05, floor = Math.max(from, 0);
      if (part.boards === 'upright') for (let s = gap; s < w.length; s += gap) pane(w, s, s + thin, floor, 99, wall, 0.03, 0.82);
      else for (let y = floor + gap; y < Math.max(to, height(w, w.length / 2)) - 0.1; y += gap) {
        // Lying boards end at the slopes of a gable.
        const steep = height(w, 0) === height(w, w.length) && y > to ? (w.length / 2) * ((y - to) / (top - to)) : 0;
        if (w.length - steep * 2 > 0.3 && y < height(w, w.length / 2)) k.quad(wall, f(...w.at(steep, y, 0.03)), f(...w.at(w.length - steep, y, 0.03)), f(...w.at(w.length - steep, y + thin, 0.03)), f(...w.at(steep, y + thin, 0.03)), 0.82);
      }
    }
    if (part.plinth) pane(w, 0, w.length, Math.max(from, -1), part.plinth.h - Math.max(from, -1), part.plinth.colour, 0.08);
    if (part.corners) for (const s of [0, w.length - 0.22]) pane(w, s, s + 0.22, Math.max(from, part.plinth?.h ?? 0), 99, part.corners, 0.07);
  }
  for (const { on = 'all', y, h, colour } of part.bands ?? []) for (const w of chosen(on, walls)) pane(w, 0, w.length, y, h, colour, 0.1);
  for (const { on, y, h, colour, from: a = 0, to: b } of part.fields ?? []) for (const w of chosen(on, walls)) pane(w, a, b ?? w.length, y, h, colour, 0.06);
  for (const o of part.windows ?? []) for (const w of chosen(o.on, walls)) for (const y of typeof o.y === 'number' ? [o.y] : o.y) for (const middle of middles(o, w.length)) {
    const { w: wide, h, glass = GLASS, frame = FRAME, shape = 'square', panes: [across, up] = [1, 1] } = o;
    if (!fits(w, middle - wide / 2, middle + wide / 2, y + h)) continue;
    const rim = Math.min(0.13, wide * 0.12), bar = Math.min(0.08, wide * 0.08);
    if (shape === 'square') {
      pane(w, middle - wide / 2 - rim, middle + wide / 2 + rim, y - rim, h + rim * 2, frame, 0.12);
      pane(w, middle - wide / 2, middle + wide / 2, y, h, glass, 0.17);
    } else {
      curved(w, middle, y - rim, wide + rim * 2, h + rim * 2, shape, frame, 0.12);
      curved(w, middle, y, wide, h, shape, glass, 0.17);
    }
    for (let i = 1; i < across; i++) pane(w, middle - wide / 2 + (wide * i) / across - bar / 2, middle - wide / 2 + (wide * i) / across + bar / 2, y, shape === 'arch' ? h - wide * 0.12 : h, frame, 0.22);
    for (let i = 1; i < up; i++) pane(w, middle - wide / 2, middle + wide / 2, y + (h * i) / up - bar / 2, bar, frame, 0.22);
  }
  for (const { on, at, y = 0, w: wide, h, colour, frame = FRAME, arch } of part.doors ?? []) for (const w of chosen(on, walls)) {
    const middle = at ?? w.length / 2;
    if (arch) {
      curved(w, middle, y, wide + 0.3, h + 0.15, 'arch', frame, 0.12);
      curved(w, middle, y, wide, h, 'arch', colour, 0.18);
    } else {
      pane(w, middle - wide / 2 - 0.15, middle + wide / 2 + 0.15, y, h + 0.15, frame, 0.12);
      pane(w, middle - wide / 2, middle + wide / 2, y, h, colour, 0.18);
    }
    if (wide > 1.3) pane(w, middle - 0.03, middle + 0.03, y, arch ? h - wide * 0.1 : h, frame, 0.22, 0.8);
  }
  for (const { on, at, y, h, text, colour } of part.signs ?? []) for (const w of chosen(on, walls)) {
    const dot = h / 7, start = (at ?? w.length / 2) - ((text.length * 6 - 1) * dot) / 2;
    [...text.toUpperCase()].forEach((letter, n) => LETTERS[letter]?.forEach((line, row) => {
      for (let c = 0; c < 5; c++) {
        if (!(line & (16 >> c))) continue;
        let end = c;
        while (end < 4 && line & (16 >> (end + 1))) end++;
        const s = start + (n * 6 + c) * dot;
        pane(w, s, s + (end - c + 1) * dot, y + (6 - row) * dot, dot * 1.03, colour, 0.24);
        c = end;
      }
    }));
  }
  for (const { on, at, y, r, face = '#f4f1e6', hands = '#26282b' } of part.clocks ?? []) for (const w of chosen(on, walls)) {
    const middle = at ?? w.length / 2;
    curved(w, middle, y - r * 1.12, r * 2.24, r * 2.24, 'round', hands, 0.16);
    curved(w, middle, y - r, r * 2, r * 2, 'round', face, 0.22);
    for (const [turn, long] of [[-0.9, 0.6], [0.9, 0.82]]) k.beam(f, w.at(middle, y, 0.28), w.at(middle + Math.sin(turn) * r * long, y + Math.cos(turn) * r * long, 0.28), r * 0.12, hands);
  }

  /** The ring moved outwards by `by` metres. */
  const grown = (by: number) => ring.map((_, i): Spot => {
    const before = walls[(i + ring.length - 1) % ring.length], after = walls[i], here = ring[i];
    const a = before.at(0, 0, 1), b = before.at(0, 0, 0), c = after.at(0, 0, 1), d = after.at(0, 0, 0);
    const [mx, mz, nx, nz] = [a[0] - b[0], a[2] - b[2], c[0] - d[0], c[2] - d[2]], scale = by / Math.max(0.35, 1 + mx * nx + mz * nz);
    return [here[0] + (mx + nx) * scale, here[1] + (mz + nz) * scale];
  });
  function cover(outline: readonly Spot[], y: number, colour: string) {
    for (const face of ShapeUtils.triangulateShape(outline.map(([u, v]) => new Vector2(u, v)), [])) k.face(colour, 1, ...face.map((i) => p(outline[i], y)));
  }
  const rim = (a: Spot, b: Spot, ya: number, yb: number, h = 0.26) => k.quad(edge, p(a, ya - h), p(b, yb - h), p(b, yb + 0.02), p(a, ya + 0.02));
  if (roof.form === 'none') return;
  if (roof.form === 'flat' || top <= to + 0.05) {
    cover(ring, to - 0.05, tint);
    const lip = grown(0.08);
    lip.forEach((a, i) => rim(a, lip[(i + 1) % lip.length], to + 0.1, to + 0.1, 0.32));
  } else if (roof.form === 'gable' && ring.length === 4) {
    const [a, b, c, d] = ridge ? [ring[1], ring[2], ring[3], ring[0]] : ring;
    const mix = (s: Spot, t: Spot, by: number): Spot => [s[0] + (t[0] - s[0]) * by, s[1] + (t[1] - s[1]) * by];
    const start = mix(d, a, 0.5), end = mix(c, b, 0.5), long = Math.hypot(end[0] - start[0], end[1] - start[1]), deep = Math.hypot(a[0] - start[0], a[1] - start[1]);
    const [s, e] = [mix(start, end, -over / long), mix(start, end, 1 + over / long)], low = to - ((top - to) * over) / deep + 0.1;
    for (const [q, r] of [[a, b], [d, c]] as const) {
      const outer = (corner: Spot, on: Spot, tip: Spot): Spot => [tip[0] + (corner[0] - on[0]) * (1 + over / deep), tip[1] + (corner[1] - on[1]) * (1 + over / deep)];
      const [near, far] = [outer(q, start, s), outer(r, end, e)];
      k.quad(tint, p(s, top + 0.1), p(e, top + 0.1), p(far, low), p(near, low));
      rim(near, far, low, low);
      rim(s, near, top + 0.1, low);
      rim(e, far, top + 0.1, low);
    }
  } else if (roof.form === 'shed' && roof.high !== undefined && ring.length === 4) {
    const out = grown(over), tall = (i: number) => (i === roof.high || i === (roof.high! + 1) % 4 ? top : to) + 0.1;
    const [a, b, c, d] = out.map((spot, i) => p(spot, tall(i)));
    k.quad(tint, a, b, c, d);
    out.forEach((spot, i) => rim(spot, out[(i + 1) % 4], tall(i), tall((i + 1) % 4)));
  } else {
    // Sloping in from every wall: to a point, or to a flat middle when there is no room for one.
    const middle: Spot = [ring.reduce((sum, [u]) => sum + u, 0) / ring.length, ring.reduce((sum, [, v]) => sum + v, 0) / ring.length];
    const eaves = grown(over);
    if (roof.form === 'spire' && roof.flare) {
      // A foot that bends outwards, and the steep part from there.
      const wide = grown(roof.flare), knee = to + (top - to) * 0.14, narrow = ring.map(([u, v]): Spot => [middle[0] + (u - middle[0]) * 0.8, middle[1] + (v - middle[1]) * 0.8]);
      ring.forEach((_, i) => {
        const j = (i + 1) % ring.length, shade = 0.94 + 0.06 * (i % 2);
        k.quad(tint, p(wide[i], to), p(wide[j], to), p(narrow[j], knee), p(narrow[i], knee), shade);
        k.face(tint, shade, p(narrow[i], knee), p(narrow[j], knee), p(middle, top));
        rim(wide[i], wide[j], to, to, 0.25);
      });
      return;
    }
    const inside = roof.form === 'spire' ? ring.map(() => middle) : hipped(ring, roof.ridge);
    ring.forEach((_, i) => {
      const j = (i + 1) % ring.length;
      k.quad(tint, p(eaves[i], to + 0.02), p(eaves[j], to + 0.02), p(inside[j], top), p(inside[i], top), 0.94 + 0.06 * (i % 2));
      rim(eaves[i], eaves[j], to + 0.02, to + 0.02, 0.2);
    });
    if (roof.form === 'hip' && ring.length !== 4) cover(inside, top, tint);
  }
}

/** Where the slopes of a hipped roof end: on a ridge over four corners, or on a smaller outline. */
function hipped(ring: readonly Spot[], ridge?: Roof['ridge']): Spot[] {
  const u = ring.reduce((sum, p) => sum + p[0], 0) / ring.length, v = ring.reduce((sum, p) => sum + p[1], 0) / ring.length;
  if (ring.length !== 4) return ring.map(([a, b]) => [u + (a - u) * 0.45, v + (b - v) * 0.45]);
  const turned = ridgeOf(ring, ridge), [a, b, c, d] = turned ? [ring[1], ring[2], ring[3], ring[0]] : ring;
  const start = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], end = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
  const long = Math.hypot(end[0] - start[0], end[1] - start[1]), wide = Math.hypot(a[0] - d[0], a[1] - d[1]), cut = Math.min(0.5, wide / 2 / long);
  const s: Spot = [start[0] + (end[0] - start[0]) * cut, start[1] + (end[1] - start[1]) * cut], e: Spot = [end[0] - (end[0] - start[0]) * cut, end[1] - (end[1] - start[1]) * cut];
  return turned ? [s, s, e, e] : [s, e, e, s];
}

function add(k: Shapes, f: Frame, extra: Extra) {
  switch (extra.kind) {
    case 'box': {
      const [l, h, w] = extra.size;
      return k.box(f, extra.at[0], extra.y, extra.at[1], l, h, w, extra.colour);
    }
    case 'post': return k.pillar(f, extra.at[0], extra.y ?? -0.5, extra.at[1], extra.r, extra.h, extra.colour, extra.top ?? extra.r, extra.sides ?? 8);
    case 'ball': return k.ball(f, extra.at[0], extra.y, extra.at[1], extra.r, extra.colour);
    case 'beam': return k.beam(f, extra.from, extra.to, extra.thick, extra.colour);
    case 'cross': {
      const [u, v] = extra.at, { y, h, colour } = extra, thick = h * 0.09;
      k.beam(f, [u, y, v], [u, y + h, v], thick, colour);
      k.beam(f, [u - h * 0.28, y + h * 0.68, v], [u + h * 0.28, y + h * 0.68, v], thick, colour);
      return k.beam(f, [u, y + h * 0.68, v - h * 0.28], [u, y + h * 0.68, v + h * 0.28], thick, colour);
    }
    case 'flag': {
      const [u, v] = extra.at, { h } = extra, wide = h * 0.22, tall = wide * 0.73;
      k.beam(f, [u, -0.5, v], [u, h, v], 0.14, '#f4f4f0', 0.08);
      const strip = (a: number, b: number, low: number, high: number, tint: string, out: number) => {
        for (const side of [-out, out]) k.quad(tint, f(u + a * wide, h - 0.2 - (1 - low) * tall, v + side), f(u + b * wide, h - 0.2 - (1 - low) * tall, v + side), f(u + b * wide, h - 0.2 - (1 - high) * tall, v + side), f(u + a * wide, h - 0.2 - (1 - high) * tall, v + side));
      };
      strip(0.02, 1, 0, 1, '#ba0c2f', 0.01);
      strip(0.27, 0.45, 0, 1, '#ffffff', 0.05);
      strip(0.02, 1, 0.375, 0.625, '#ffffff', 0.05);
      strip(0.32, 0.41, 0, 1, '#00205b', 0.09);
      return strip(0.02, 1, 0.44, 0.56, '#00205b', 0.09);
    }
    case 'steps': {
      const { at: [u, v], size: [l, w], h, count, down, colour } = extra, sign = down.endsWith('+') ? 1 : -1, way = down.startsWith('u');
      for (let i = 0; i < count; i++) {
        const keep = 1 - i / count, tall = (h * (i + 1)) / count, shift = (sign * -(1 - keep)) / 2;
        k.box(f, u + (way ? shift * l : 0), tall - h / count - (i ? 0 : 0.6), v + (way ? 0 : shift * w), way ? l * keep : l, h / count + (i ? 0 : 0.6), way ? w : w * keep, colour, 0.94 + 0.06 * (i % 2));
      }
    }
  }
}

/** The landmark that a sheet describes. */
export function modelled(sheet: Sheet): Landmark {
  const turn = (sheet.turn * Math.PI) / 180, c = Math.cos(turn), s = Math.sin(turn);
  const reach = Math.max(...sheet.parts.flatMap((part) => corners(part).map(([u, v]) => Math.hypot(u, v))));
  return {
    name: sheet.name, at: sheet.at, base: sheet.base, replaces: sheet.replaces, reach: Math.ceil(reach) + 1,
    build(k, f) {
      const own: Frame = (u, y, v) => f(u * c - v * s, y, u * s + v * c);
      for (const part of sheet.parts) build(k, own, part);
      for (const extra of sheet.extras ?? []) add(k, own, extra);
    },
  };
}
