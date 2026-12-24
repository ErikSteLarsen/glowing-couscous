import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';

/** Three of the wooden churches at the Maihaugen open-air museum, on their mapped footprints. */
type Ground = readonly [number, number];
type Wall = { tint: string; other: string; upright?: boolean };

const TAR: Wall = { tint: '#3a2a20', other: '#2a1f19' };
const BOARDS: Wall = { tint: '#553122', other: '#3c241a', upright: true };
const BROWN: Wall = { tint: '#6e4730', other: '#593a28' };
const SHINGLE = ['#5a5550', '#524e49'] as const;
const STONE = '#817e76';
const DARK = '#17120f';

/** The frame turned so that x runs along the building, `angle` degrees from east towards south. */
function turned(f: Frame, angle: number): Frame {
  const c = Math.cos((angle * Math.PI) / 180), s = Math.sin((angle * Math.PI) / 180);
  return (x, y, z) => f(x * c - z * s, y, x * s + z * c);
}
/** A quarter turn, so that what is built along x runs along z. */
const across = (f: Frame): Frame => (x, y, z) => f(-z, y, x);

/** A wall of logs or boards from `a` to `b`, with the gable above it up to `peak`. */
function wall(k: Shapes, f: Frame, a: Ground, b: Ground, from: number, eave: number, w: Wall, peak = eave) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const p = (t: number, y: number) => f(a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t);
  // How much of the wall is left at each side at a height: the whole below the eave, a point at the peak.
  const cut = (y: number) => (y <= eave || peak <= eave ? 0 : Math.min(0.5, (y - eave) / (peak - eave) / 2));
  if (w.upright) {
    const n = Math.max(2, Math.round(long / 0.32));
    const top = (t: number) => eave + (peak - eave) * (1 - Math.abs(2 * t - 1));
    for (let i = 0; i < n; i++) {
      const s = i / n, e = (i + 1) / n;
      k.quad(i % 2 ? w.other : w.tint, p(s, from), p(e, from), p(e, top(e)), p(s, top(s)));
    }
    return;
  }
  for (let y = from, i = 0; y < peak - 0.01; i++) {
    const next = Math.min(peak, y < eave - 0.01 ? Math.min(eave, y + 0.3) : y + 0.3);
    const s = cut(y), e = cut(next);
    k.quad(i % 2 ? w.other : w.tint, p(s, y), p(1 - s, y), p(1 - e, next), p(e, next));
    y = next;
  }
}
/** The notched log ends that stick out at a corner. */
function notches(k: Shapes, f: Frame, x: number, z: number, to: number, tint: string) {
  for (let y = 0.3; y < to - 0.2; y += 0.6) k.box(f, x, y, z, 0.34, 0.28, 0.34, tint);
}
/** A steep shingled roof with its ridge along x, barge boards on the ends and a carved crest. */
function roof(k: Shapes, f: Frame, a: number, b: number, half: number, eave: number, ridge: number, o: { over?: number; crest?: boolean; barge?: string; ends?: readonly number[]; z?: number; shingle?: readonly [string, string] } = {}) {
  const { over = 0.4, crest = true, barge = '#3b261b', ends = [a, b], z = 0, shingle = SHINGLE } = o;
  const slope = (ridge - eave) / half, wide = half + over, foot = eave - over * slope, courses = 7;
  for (const side of [-1, 1]) {
    for (let i = 0; i < courses; i++) {
      const at = (x: number, t: number) => f(x, ridge + (foot - ridge) * t + 0.06, z + side * wide * t);
      k.quad(shingle[i % 2], at(a, i / courses), at(b, i / courses), at(b, (i + 1) / courses), at(a, (i + 1) / courses), side < 0 ? 0.95 : 1.05);
    }
    for (const x of ends) k.beam(f, [x, ridge + 0.02, z], [x, foot, z + side * wide], 0.2, barge);
    k.beam(f, [a, foot, z + side * wide], [b, foot, z + side * wide], 0.14, barge);
  }
  k.beam(f, [a, ridge + 0.08, z], [b, ridge + 0.08, z], 0.16, barge);
  if (crest) for (let x = a + 0.3; x < b - 0.2; x += 0.42) k.box(f, x, ridge + 0.12, z, 0.2, 0.2, 0.08, barge);
}
/** A window on a face of constant x (`face` is the way it looks) with a frame and glazing bars. */
function pane(k: Shapes, f: Frame, x: number, face: number, z: number, y: number, w: number, h: number, frame: string, bars = 2) {
  k.box(f, x + face * 0.06, y, z, 0.12, h, w, frame);
  k.box(f, x + face * 0.13, y + 0.1, z, 0.04, h - 0.2, w - 0.2, '#2b3338');
  for (let i = 1; i <= bars; i++) k.box(f, x + face * 0.16, y + 0.1, z - w / 2 + (i * w) / (bars + 1), 0.04, h - 0.2, 0.06, frame);
  k.box(f, x + face * 0.16, y + h / 2 - 0.03, z, 0.04, 0.06, w - 0.2, frame);
}
function cross(k: Shapes, f: Frame, x: number, y: number, z: number, h: number, tint: string) {
  k.beam(f, [x, y, z], [x, y + h, z], 0.11, tint);
  k.beam(f, [x, y + h * 0.66, z - h * 0.27], [x, y + h * 0.66, z + h * 0.27], 0.11, tint);
}

/** A dragon head rearing from the top of a gable, looking out along `way`. */
function dragon(k: Shapes, f: Frame, x: number, y: number, way: number) {
  const tint = '#4a372a';
  const points = [[0, 0], [0.32, 0.55], [0.2, 1.05], [0.3, 1.4], [0.85, 1.55]] as const;
  for (let i = 0; i + 1 < points.length; i++) k.beam(f, [x + way * points[i][0], y + points[i][1], 0], [x + way * points[i + 1][0], y + points[i + 1][1], 0], 0.22 - i * 0.02, tint, 0.2 - i * 0.02);
  k.beam(f, [x + way * 0.45, y + 1.38, 0], [x + way * 0.9, y + 1.25, 0], 0.08, tint);
  k.beam(f, [x + way * 0.32, y + 1.45, 0], [x + way * 0.05, y + 1.75, 0], 0.07, tint);
}

function garmo(k: Shapes, base: Frame) {
  const f = turned(base, -23), t = across(f);
  const red = '#a2432c';
  const shingle = ['#4d4945', '#423e3b'] as const;
  // The long nave under one tall roof, and the short, lower and narrower choir east of it, in upright boards.
  for (const [a, b, half, eave, ridge] of [[-7, 4.9, 2.75, 5.3, 8.8], [4.9, 8.4, 2.6, 3.8, 6.1]] as const) {
    for (const z of [-half, half]) wall(k, f, [a, z], [b, z], 0.25, eave, BOARDS);
    for (const x of [a, b]) wall(k, f, [x, -half], [x, half], 0.25, eave, BOARDS, ridge);
    for (const x of [a, b]) for (const z of [-half, half]) k.box(f, x, -1, z, 0.3, eave + 1, 0.3, '#2c1c14');
  }
  roof(k, f, -7.45, 5.3, 2.75, 5.3, 8.8, { shingle });
  roof(k, f, 4.9, 8.9, 2.6, 3.8, 6.1, { ends: [8.9], shingle });
  // The two cross arms, in logs; `t` runs south.
  for (const way of [-1, 1]) {
    const end = way * 6.33, inside = way * 2.75;
    for (const x of [-2.6, 2.6]) wall(k, t, [inside, x + 0.4], [end, x + 0.4], 0.25, 3.3, TAR);
    wall(k, t, [end, -2.2], [end, 3], 0.25, 3.3, TAR, 6.1);
    for (const z of [-2.2, 3]) notches(k, t, end, z, 3.3, TAR.tint);
    roof(k, t, Math.min(end + way * 0.45, way * 0.6), Math.max(end + way * 0.45, way * 0.6), 2.6, 3.3, 6.1, { z: 0.4, ends: [end + way * 0.45], shingle });
    pane(k, t, end, way, 0.4, 1.3, 1, 1.1, red);
  }
  // `t`'s z is `f`'s -x, so the windows on the long sides of the arms face east and west.
  for (const z of [-4.5, 4.5]) {
    for (const [x, way] of [[2.2, 1], [-3, -1]] as const) pane(k, f, x, way, z, 1.25, 1.4, 1.1, red, 3);
  }
  pane(k, f, 8.4, 1, 0, 1.2, 1, 1.3, red);
  for (const face of [-1, 1]) {
    pane(k, across(f), face * 2.75, face, 5, 2.1, 1.1, 1, red);
    pane(k, across(f), face * 2.75, face, -3.6, 1.5, 1.1, 1, red);
  }
  k.box(f, 6.3, 0.25, 2.65, 1.15, 2.05, 0.1, '#6b452e');
  k.box(f, 6.3, 0.25, 2.71, 0.9, 1.9, 0.08, '#3f281a');
  // The gabled porch at the west end, with its wide plank door shut.
  for (const z of [-1.75, 1.75]) wall(k, f, [-8.6, z], [-7, z], 0.25, 2.8, BOARDS);
  wall(k, f, [-8.6, -1.75], [-8.6, 1.75], 0.25, 2.8, BOARDS, 5.2);
  for (const z of [-1.75, 1.75]) k.box(f, -8.62, -0.5, z, 0.24, 3.3, 0.24, '#4a2e20');
  k.box(f, -8.65, 0.25, 0, 0.1, 2.45, 2.2, '#7a5034');
  for (let i = 0; i < 6; i++) k.box(f, -8.72, 0.3, -0.8 + i * 0.32, 0.04, 2.25, 0.29, i % 2 ? '#4f3020' : '#5c3926');
  k.box(f, -9.05, -0.5, 0, 0.8, 0.75, 2.4, STONE);
  roof(k, f, -8.95, -7, 1.75, 2.8, 5.2, { ends: [-8.95], crest: false, barge: '#6b452e', shingle });
  k.beam(f, [-8.95, 5.2, 0], [-8.95, 5.75, 0], 0.1, '#2b2621');
  // Stone footing.
  k.box(f, 0.7, -2, 0, 15.6, 2.3, 5.7, STONE, 0.9);
  k.box(f, -0.4, -2, 0, 5.4, 2.29, 12.9, STONE, 0.9);
  k.box(f, -7.8, -2, 0, 1.7, 2.28, 3.7, STONE, 0.9);
  // The boarded turret over the crossing, its small arched openings, and the tall shingled spire.
  const x = -0.4;
  k.box(f, x, 7, 0, 2, 2.7, 2, '#70472b');
  for (let y = 7.6; y < 9.6; y += 0.32) k.box(f, x, y, 0, 2.06, 0.05, 2.06, '#4b301f');
  for (const way of [-1, 1]) {
    for (const [g, at] of [[f, x], [across(f), 0]] as const) {
      const face = at + way * 1.08, mid = g === f ? 0 : -x;
      k.box(g, face - way * 0.03, 8.3, mid, 0.06, 0.7, 0.44, '#b08a4c');
      k.poly(g, '#b08a4c', [[face, 9, mid - 0.22], [face, 9, mid + 0.22], [face, 9.16, mid + 0.13], [face, 9.22, mid], [face, 9.16, mid - 0.13]]);
    }
  }
  k.pillar(f, x, 9.7, 0, 1.65, 0.45, shingle[1], 0.95, 8);
  for (let i = 0; i < 8; i++) {
    const r = (n: number) => 0.95 * (1 - n / 8.3);
    k.pillar(f, x, 10.15 + i * 0.85, 0, r(i), 0.85, i % 2 ? '#655748' : '#4b4034', r(i + 1), 8, false);
  }
  for (const u of [-1, 1]) for (const v of [-1, 1]) {
    k.pillar(f, x + u * 0.95, 9.75, v * 0.95, 0.2, 0.55, '#6b4a30', 0.2, 6);
    k.pillar(f, x + u * 0.95, 10.3, v * 0.95, 0.27, 1.05, shingle[1], 0.03, 6, false);
    cross(k, f, x + u * 0.95, 11.3, v * 0.95, 0.65, '#2b2621');
  }
  k.beam(f, [x, 16.8, 0], [x, 18.4, 0], 0.08, '#2b2621');
  cross(k, f, x, 17.3, 0, 0.75, '#2b2621');
  k.box(f, x + 0.28, 18.1, 0, 0.5, 0.22, 0.05, '#2b2621');
  dragon(k, f, -7.4, 8.8, -1);
  dragon(k, f, 5.25, 8.8, 1);
  for (const way of [-1, 1]) dragon(k, (u, y, v) => t(u, y, v + 0.4), way * 6.7, 6.1, way);
}

function isum(k: Shapes, base: Frame) {
  const f = turned(base, 10);
  const barge = '#6e2f2b';
  // The chapel, `z` measured from its ridge.
  const nave: Frame = (x, y, z) => f(x, y, z - 0.65);
  for (const z of [-3.1, 3.1]) wall(k, nave, [-3.4, z], [5.8, z], 0.45, 2.9, BROWN);
  for (const x of [-3.4, 5.8]) wall(k, nave, [x, -3.1], [x, 3.1], 0.45, 2.9, BROWN, 6.4);
  for (const x of [-3.4, 5.8]) for (const z of [-3.1, 3.1]) notches(k, nave, x, z, 2.9, '#8a5a38');
  roof(k, nave, -3.6, 6.3, 3.1, 2.9, 6.4, { over: 0.55, crest: false, barge, ends: [6.3, -3.6] });
  k.beam(nave, [-3.6, 6.52, 0], [6.3, 6.52, 0], 0.14, '#b79a6a');
  for (let x = -3.2; x < 6; x += 0.5) k.box(nave, x, 6.55, 0, 0.16, 0.16, 0.18, '#3a2b20');
  cross(k, nave, 6.3, 6.4, 0, 1, '#b9a68a');
  cross(k, nave, -3.6, 6.4, 0, 0.8, '#3a2b20');
  // Stained glass in a long frame on the east gable.
  k.box(nave, 5.86, 1.75, 0, 0.12, 1.15, 2.5, '#8a5c3c');
  for (let i = 0; i < 4; i++) {
    k.box(nave, 5.94, 1.9, -0.84 + i * 0.56, 0.06, 0.85, 0.44, i % 2 ? '#4d6155' : '#56485a');
    k.box(nave, 5.99, 2.28, -0.84 + i * 0.56, 0.04, 0.06, 0.44, '#8a5c3c');
  }
  // Two round-arched doors on the south side.
  for (const x of [-1.1, 2.3]) {
    const arch = (r: number, z: number, tint: string) => {
      const points: Array<[number, number, number]> = [[x - r, 0.55, z], [x + r, 0.55, z]];
      for (let i = 0; i <= 6; i++) points.push([x + r * Math.cos((i * Math.PI) / 6), 2.05 + r * Math.sin((i * Math.PI) / 6), z]);
      k.poly(nave, tint, points);
    };
    arch(0.75, 3.17, '#8a5c3c');
    arch(0.52, 3.24, '#3f271a');
    k.box(nave, x, 0.55, 3.27, 0.06, 1.95, 0.02, '#1f140e');
    k.box(nave, x, 0.15, 3.55, 1.7, 0.35, 0.8, STONE);
  }
  k.box(nave, 0.6, 1.5, 3.19, 0.55, 0.75, 0.08, '#7c3b28');
  k.box(f, 1.2, -2, -0.65, 9.5, 2.5, 6.5, STONE, 0.92);
  // Dry-laid stones along the two sides that show.
  for (let i = 0; i < 30; i++) {
    const row = i % 3, along = Math.floor(i / 3) * 0.93 + row * 0.3, tint = i % 4 ? '#99958b' : '#6f6c66';
    k.box(nave, -3 + along, -0.55 + row * 0.33, 3.27, 0.72, 0.28, 0.14, tint);
    if (along < 6) k.box(nave, 5.99, -0.55 + row * 0.33, -2.8 + along * 0.95, 0.14, 0.28, 0.72, tint);
  }
  // The square log tower at the south-west corner, with its two stacked pyramid roofs.
  const x = -4.7, z = 2.55, half = 1.9;
  const corners = [[x - half, z - half], [x + half, z - half], [x + half, z + half], [x - half, z + half]] as const;
  corners.forEach((a, i) => wall(k, f, a, corners[(i + 1) % 4], -1.5, 4.75, BROWN));
  for (const [a, b] of corners) notches(k, f, a, b, 4.75, '#8a5a38');
  /** A square roof in courses, from half-width `low` at `y` to half-width `high` at `top`. */
  const pyramid = (y: number, low: number, top: number, high: number) => {
    const courses = 4;
    for (let i = 0; i < courses; i++) {
      const at = (j: number) => ({ y: y + ((top - y) * j) / courses, r: low + ((high - low) * j) / courses });
      const p = at(i), q = at(i + 1);
      for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const corner = (c: { y: number; r: number }, s: number) => f(x + u * c.r - v * s * c.r, c.y, z + v * c.r + u * s * c.r);
        k.quad(SHINGLE[i % 2], corner(p, -1), corner(p, 1), corner(q, 1), corner(q, -1), u + v > 0 ? 1.05 : 0.92);
      }
    }
  };
  k.box(f, x, 4.72, z, 4.7, 0.12, 4.7, '#46604f');
  pyramid(4.84, 2.4, 5.7, 1.3);
  k.box(f, x, 5.5, z, 2.45, 1.3, 2.45, '#5a3a28');
  for (const y of [5.85, 6.25]) k.box(f, x, y, z, 2.52, 0.12, 2.52, '#3a281d');
  k.box(f, x, 6.75, z, 3.2, 0.12, 3.2, '#3a281d');
  pyramid(6.85, 1.65, 8.5, 0.04);
  k.beam(f, [x, 8.4, z], [x, 9.3, z], 0.09, '#3a2b20');
  k.ball(f, x, 8.75, z, 0.17, '#3a2b20');
  k.box(f, x + 0.2, 9.05, z, 0.35, 0.18, 0.05, '#3a2b20');
}

function fisker(k: Shapes, base: Frame) {
  const f = turned(base, 29);
  const barge = '#3d251a', trim = '#4c3022';
  for (const z of [-2.3, 2.3]) wall(k, f, [-3, z], [4.3, z], 0.4, 2.65, TAR);
  for (const x of [-3, 4.3]) wall(k, f, [x, -2.3], [x, 2.3], 0.4, 2.65, TAR, 5.4);
  for (const x of [-3, 4.3]) for (const z of [-2.3, 2.3]) notches(k, f, x, z, 2.65, '#453226');
  roof(k, f, -3.35, 4.7, 2.3, 2.65, 5.4, { over: 0.4, barge, shingle: ['#514a42', '#433d37'] });
  for (const x of [-3.35, 4.7]) cross(k, f, x, 5.45, 0, 0.85, '#2b211b');
  k.box(f, 0.65, -1.5, 0, 7.5, 1.95, 4.75, STONE);
  k.box(f, -3.7, -1.5, 0, 1.5, 1.85, 4.75, STONE, 0.9);
  // The diamond-glazed window in the west gable.
  const lozenge = (x: number, r: number, h: number, tint: string) =>
    k.poly(f, tint, [[x, 3.35, -r], [x, 3.35, r], [x, 3.35 + h * 0.65, r], [x, 3.35 + h, 0], [x, 3.35 + h * 0.65, -r]]);
  lozenge(-3.08, 0.4, 0.95, trim);
  lozenge(-3.14, 0.27, 0.8, '#8b948f');
  k.box(f, -3.06, 0.4, 0, 0.08, 1.9, 1, DARK);
  k.box(f, 3, 1.5, 2.37, 0.4, 0.45, 0.1, trim);
  k.box(f, 3, 1.56, 2.43, 0.28, 0.33, 0.04, '#8b948f');
  // The open porch: boarded below, small round arches above.
  const front = -4.4;
  const gallery = (g: Frame, at: number, way: number, from: number, to: number, n: number) => {
    const step = (to - from) / n;
    k.box(g, at, 0.35, (from + to) / 2, 0.12, 0.85, to - from, TAR.tint);
    for (let v = from + 0.14; v < to; v += 0.27) k.box(g, at + way * 0.07, 0.4, v, 0.03, 0.75, 0.08, TAR.other);
    k.box(g, at, 1.2, (from + to) / 2, 0.22, 0.12, to - from, trim);
    k.box(g, at, 1.92, (from + to) / 2, 0.14, 0.22, to - from, TAR.tint);
    for (let i = 0; i <= n; i++) k.box(g, at, 1.3, from + i * step, 0.13, 0.65, 0.1, trim);
    for (let i = 0; i < n; i++) for (const side of [0, 1]) {
      const v = from + (i + side) * step, in_ = side ? -1 : 1;
      k.poly(g, TAR.tint, [[at, 1.93, v], [at, 1.93, v + in_ * step * 0.5], [at, 1.85, v + in_ * step * 0.22], [at, 1.66, v + in_ * step * 0.06], [at, 1.66, v]]);
    }
  };
  gallery(f, front, -1, -2.3, -0.65, 3);
  gallery(f, front, -1, 0.65, 2.3, 3);
  for (const way of [-1, 1]) gallery(across(f), way * 2.3, way, 3, -front, 2);
  for (const z of [-2.3, -0.65, 0.65, 2.3]) k.box(f, front, 0.2, z, 0.22, 1.95, 0.22, '#3f291d');
  // A lean-to roof over each side of the porch and a small gable over the door.
  for (const side of [-1, 1]) {
    k.quad('#62564a', f(front - 0.4, 2.02, side * 0.6), f(front - 0.4, 2.02, side * 2.75), f(-3, 2.85, side * 2.45), f(-3, 2.85, side * 0.6));
    k.beam(f, [front - 0.4, 2.02, side * 0.6], [front - 0.4, 2.02, side * 2.75], 0.14, trim);
    k.beam(f, [front - 0.4, 2.02, side * 2.75], [-3, 2.85, side * 2.45], 0.14, barge);
  }
  wall(k, f, [front, -0.75], [front, 0.75], 2.1, 2.2, TAR, 2.95);
  roof(k, f, front - 0.5, -3, 0.85, 2.3, 3.45, { over: 0.2, barge: trim, ends: [front - 0.5], crest: false, shingle: ['#6a5848', '#57483b'] });
  cross(k, f, front - 0.45, 3.45, 0, 0.55, '#2b211b');
  k.box(f, front - 0.5, -0.5, 0, 0.8, 0.75, 1.4, '#9a968c');
}

export const landmarks: readonly Landmark[] = [
  { name: 'Isumkapellet', at: [525.8, 692.5], base: 254.9, replaces: [365825795], reach: 9, build: isum },
  { name: 'Garmo stavkirke', at: [510.0, 506.2], base: 251.6, replaces: [537756645], reach: 11, build: garmo },
  { name: 'Fiskerkapellet', at: [663.4, 523.1], base: 271.4, replaces: [365826016], reach: 6, build: fisker },
];
