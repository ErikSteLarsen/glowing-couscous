import * as T from 'three';
import type { Landmark } from '../town-landmark';
import type { Frame, Shapes } from '../kit';
import { lettering } from '../drammen-new-parts';
import { around, clock, cross, opening, place, prism, span, taper, walls, type Opening, type Spot, type Wall } from '../drammen-old-town-parts';

// Grimstad kirke, 1881: a cruciform wooden church in cream with yellow framing, red bands and a slate roof.
const BOARD = '#e9e7da', YELLOW = '#e6d27c', RED = '#8c3b3e', SLATE = '#71767a', DARK_SLATE = '#44484f', STONE = '#b5ab95', FRAME = '#6f3034', PANE = '#34404a';
const EAVES = 7.3, RIDGE = 14.5;

/** Foundation, the two red bands, the board under the eaves and upright yellow framing on one wall. */
function framing(k: Shapes, w: Wall, eaves: number, posts: readonly number[] = []) {
  const strip = (y: number, h: number, tint: string, out: number) => k.box(w.f, 0, y, out / 2 - 0.05, w.width + out * 2, h, out + 0.1, tint);
  strip(-3, 3.5, STONE, 0.12);
  strip(0.5, 0.25, RED, 0.18);
  strip(1.9, 0.28, RED, 0.2);
  strip(2.18, 0.14, YELLOW, 0.14);
  strip(eaves - 0.45, 0.2, YELLOW, 0.12);
  for (const x of [-w.width / 2 + 0.1, w.width / 2 - 0.1, ...posts]) k.box(w.f, x, 0.5, 0.05, 0.2, eaves - 0.6, 0.14, YELLOW);
}
/** A pointed window in a red frame, set in a yellow surround with a hood. */
function lancet(k: Shapes, f: Frame, x: number, y: number, w: number, h: number) {
  opening(k, f, x, y - 0.22, { w: w + 0.55, h: h + 0.55, trim: YELLOW, edge: 0.04, fill: YELLOW });
  opening(k, f, x, y, { w, h, arch: 'point', fill: FRAME, out: 0.1 });
  const pane: Opening = { w: w * 0.72, h: h - w * 0.35, arch: 'point', fill: PANE, bars: FRAME, grid: [1, h > 2.5 ? 4 : 1], out: 0.17 };
  opening(k, f, x, y + 0.15, pane);
  k.box(f, x, y + h + 0.33, 0.14, w + 0.8, 0.18, 0.3, YELLOW);
}
/** Barge boards, brackets and a cross on a gable; `proud` is how far the roof reaches past the wall. */
function gable(k: Shapes, f: Frame, w: number, eaves: number, h: number, proud: number) {
  const foot = eaves - 0.08 * h, half = w * 0.55, z = proud + 0.06;
  for (const s of [-1, 1]) {
    k.beam(f, [s * half, foot, z], [0, eaves + h, z], 0.34, RED);
    k.beam(f, [s * (half - 0.35), foot - 0.16, z - 0.05], [0, eaves + h - 0.45, z - 0.05], 0.16, YELLOW);
    for (const t of [0.3, 0.62]) {
      const x = s * half * (1 - t), y = foot + (eaves + h - foot) * t - 0.4;
      k.beam(f, [x, y - 0.8, 0.1], [x, y, z - 0.1], 0.15, YELLOW);
    }
  }
  cross(k, f, 0, eaves + h + 0.15, z - 0.2, 1, YELLOW);
}
/** A low wing with a hipped slate roof. */
function low(k: Shapes, f: Frame, points: readonly Spot[], eaves: number, top: number) {
  prism(k, f, points, -3, eaves, BOARD, SLATE);
  const x = points.reduce((s, p) => s + p[0], 0) / points.length, z = points.reduce((s, p) => s + p[1], 0) / points.length;
  points.forEach(([a, b], i) => {
    const [c, d] = points[(i + 1) % points.length];
    const out = (u: number, v: number) => f(x + (u - x) * 1.14, eaves, z + (v - z) * 1.14);
    k.face(SLATE, i % 2 ? 0.9 : 1, out(a, b), out(c, d), f(x, top, z));
    k.beam(f, [x + (a - x) * 1.14, eaves, z + (b - z) * 1.14], [x, top, z], 0.12, YELLOW);
  });
}

function church(k: Shapes, ground: Frame) {
  // x runs along the church towards the east end, z towards the south side.
  const c = place(ground, 0, 0, -0.455, 0.891);
  const nave = { from: -18.2, to: 12.4, half: 9.8 }, arm = { from: -1.6, to: 12.4, half: 13.8 };
  const length = nave.to - nave.from, middle = (nave.from + nave.to) / 2, across = (arm.from + arm.to) / 2;
  k.box(c, middle, -3, 0, length, EAVES + 3, nave.half * 2, BOARD);
  k.roof(c, middle, EAVES, 0, length, RIDGE - EAVES, nave.half * 2, SLATE, BOARD);
  k.box(c, across, -3, 0, arm.to - arm.from, EAVES + 3, arm.half * 2, BOARD);
  k.roof(c, across, EAVES, 0, arm.half * 2, 6.3, arm.to - arm.from, SLATE, BOARD, 'z');

  for (const s of [-1, 1]) {
    // The long sides of the nave, four tall windows each.
    const a: Spot = [nave.from, s * nave.half], b: Spot = [arm.from, s * nave.half];
    const side = s > 0 ? span(c, a, b) : span(c, b, a), windows = [-6.1, -2.1, 1.9, 5.9];
    framing(k, side, EAVES, [-8.1, -4.1, -0.1, 3.9]);
    for (const x of windows) lancet(k, side.f, x, 2.55, 1.35, 3.6);
    // The transept end: three stepped windows over a crossed panel and a pair below.
    const e: Spot = [arm.from, s * arm.half], g: Spot = [arm.to, s * arm.half];
    const end = s > 0 ? span(c, e, g) : span(c, g, e);
    framing(k, end, EAVES, [-3.4, 3.4]);
    lancet(k, end.f, 0, 5.3, 1.25, 4.5);
    for (const x of [-1.85, 1.85]) lancet(k, end.f, x, 5.3, 0.95, 3.1);
    k.box(end.f, 0, 3.75, 0.08, 4.9, 1.4, 0.1, YELLOW);
    for (const x of [-1.6, 0, 1.6]) {
      k.box(end.f, x, 3.87, 0.12, 1.4, 1.16, 0.06, BOARD);
      k.beam(end.f, [x - 0.7, 3.85, 0.19], [x + 0.7, 5.05, 0.19], 0.12, YELLOW);
      k.beam(end.f, [x + 0.7, 3.85, 0.19], [x - 0.7, 5.05, 0.19], 0.12, YELLOW);
    }
    for (const x of [-1.85, -0.65, 0.65, 1.85]) lancet(k, end.f, x, 2.45, 0.7, 1.05);
    gable(k, end.f, arm.to - arm.from, EAVES, 6.3, arm.half * 0.06);
    for (const x of [arm.from, arm.to]) {
      const from: Spot = [x, s * nave.half], to: Spot = [x, s * arm.half];
      const flank = (s > 0) === (x === arm.from) ? span(c, from, to) : span(c, to, from);
      framing(k, flank, EAVES);
      if (x === arm.from) lancet(k, flank.f, 0, 2.8, 0.8, 3);
    }
  }

  // Chancel, sacristies and the many-sided apse at the east end.
  k.box(c, 16, -3, 0, 7.2, EAVES + 3, 12, BOARD);
  k.roof(c, 16, EAVES, 0, 7.2, 5.4, 12, SLATE, BOARD);
  const east = place(c, 19.6, 0, 1, 0), crest = place(c, nave.to, 0, 1, 0);
  framing(k, { f: east, width: 12 }, EAVES, [-3.6, 3.6]);
  gable(k, east, 12, EAVES, 5.4, 0.2);
  gable(k, crest, nave.half * 2, EAVES, RIDGE - EAVES, length * 0.03);
  for (const s of [-1, 1]) {
    lancet(k, east, s * 4.7, 2.7, 0.9, 2.7);
    const points: Spot[] = [[12.4, s * 6], [19.4, s * 6], [19.4, s * 9], [16.2, s * 10], [12.4, s * 10]];
    low(k, c, points, 3.7, 5.2);
    const outer = s > 0 ? span(c, [12.4, 10], [16.2, 10]) : span(c, [16.2, -10], [12.4, -10]);
    framing(k, outer, 3.9);
    for (const x of [-0.75, 0, 0.75]) lancet(k, outer.f, x, 2.45, 0.5, 0.9);
    const upper = s > 0 ? span(c, [12.4, 6], [19.6, 6]) : span(c, [19.6, -6], [12.4, -6]);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) lancet(k, upper.f, x, 5.1, 0.55, 1.35);
  }
  const apse: Spot[] = [[19.6, -3.3], [21.3, -3.3], [22.6, -1.4], [22.6, 1.4], [21.3, 3.3], [19.6, 3.3]];
  low(k, c, apse, 5.6, 7.8);
  for (let i = 0; i < 5; i++) framing(k, span(c, apse[i + 1], apse[i]), 5.9);

  // Tower: square, framed in yellow, clock gablets on the four sides and a slim dark spire.
  const t = place(c, -18.3, 0), wide = 6.2, top = 19;
  k.box(t, 0, -3, 0, wide, top + 3, wide, BOARD);
  const faces = around(t, wide, wide);
  faces.forEach((face, i) => {
    const front = i === 3;
    for (const [y, h, tint] of [[9, 0.26, RED], [10.9, 0.14, YELLOW], [15.8, 0.28, RED], [top - 0.35, 0.3, YELLOW]] as const) k.box(face.f, 0, y, 0.05, wide + 0.24, h, 0.14, tint);
    for (const x of [-2.98, -1.3, 1.3, 2.98]) k.box(face.f, x, 7, 0.04, 0.17, top - 7, 0.12, YELLOW);
    // Belfry louvres.
    k.box(face.f, 0, 16.4, 0.05, 2.5, 2.05, 0.1, YELLOW);
    for (const x of [-0.74, 0, 0.74]) {
      opening(k, face.f, x, 16.55, { w: 0.58, h: 1.75, arch: 'point', fill: '#4a4a48', out: 0.05 });
      for (const y of [16.8, 17.15, 17.5, 17.85]) k.box(face.f, x, y, 0.16, 0.56, 0.09, 0.06, '#c9c4ae');
    }
    // Blind lancets below a clock in its own little gable.
    for (const x of [-0.72, 0, 0.72]) lancet(k, face.f, x, 11.3, 0.46, x ? 1.7 : 1.9);
    k.poly(face.f, YELLOW, [[-1.35, 13.4, 0.2], [1.35, 13.4, 0.2], [0, 15.75, 0.2]]);
    k.poly(face.f, BOARD, [[-1, 13.55, 0.22], [1, 13.55, 0.22], [0, 15.3, 0.22]]);
    for (const s of [-1, 1]) k.beam(face.f, [s * 1.5, 13.3, 0.28], [0, 15.9, 0.28], 0.16, RED);
    clock(k, place(face.f, 0, 0.14), 0, 14.2, 0.62);
    cross(k, face.f, 0, 15.95, 0.26, 0.6, YELLOW);
    if (front) {
      for (const x of [-0.8, 0, 0.8]) lancet(k, face.f, x, 6.7, 0.55, 1.9);
      k.box(face.f, 0, 9.35, 0.06, 3.4, 1.4, 0.1, YELLOW);
      for (const x of [-1.1, 0, 1.1]) {
        k.box(face.f, x, 9.47, 0.1, 0.96, 1.16, 0.06, BOARD);
        for (const s of [-1, 1]) k.beam(face.f, [x - s * 0.48, 9.45, 0.17], [x + s * 0.48, 10.65, 0.17], 0.1, YELLOW);
      }
    }
  });
  // The spire flares out over the eaves before it runs up to the point.
  k.box(t, 0, top, 0, 7.3, 0.18, 7.3, DARK_SLATE, 0.8);
  taper(k, t, 0, top + 0.15, 0, 7.3, 7.3, 1.6, 4.5, 4.5, DARK_SLATE);
  const eight = place(t, 0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8));
  k.pillar(eight, 0, top + 1.6, 0, 2.45, 11.4, DARK_SLATE, 0.07, 8, false);
  for (const face of around(t, 4.3, 4.3)) {
    k.box(face.f, 0, top + 1.4, -0.45, 0.8, 0.9, 0.9, BOARD);
    k.roof(face.f, 0, top + 2.3, -0.55, 0.9, 0.65, 1.1, DARK_SLATE, BOARD, 'z');
    opening(k, face.f, 0, top + 1.55, { w: 0.34, h: 0.65, arch: 'point', fill: '#4a4a48' });
  }
  k.ball(t, 0, top + 13.1, 0, 0.3, DARK_SLATE);
  k.box(t, 0, top + 13.2, 0, 0.09, 1.9, 0.09, DARK_SLATE);
  k.beam(t, [-0.55, top + 14.5, 0], [0.6, top + 14.5, 0], 0.08, DARK_SLATE);
  k.box(t, 0.45, top + 14.55, 0, 0.45, 0.35, 0.05, DARK_SLATE);

  // The west gable behind the tower, with its small windows.
  const west = place(c, nave.from, 0, -1, 0);
  framing(k, { f: west, width: nave.half * 2 }, EAVES, [-6.4, 6.4]);
  gable(k, west, nave.half * 2, EAVES, RIDGE - EAVES, length * 0.03);
  for (const s of [-1, 1]) lancet(k, west, s * 7.9, 2.9, 0.75, 2.6);

  porch(k, c);
  k.box(c, 8.5, 9, -9.6, 1.1, 4.6, 1.1, '#3c3634');
}

/** The open timber porch round the foot of the tower, with its steps and dark red door. */
function porch(k: Shapes, c: Frame) {
  const front = -23.9, back = -18.2, half = 5.5, floor = 0.95, eaves = 4.3;
  k.box(c, (front + back) / 2, -3, 0, back - front, floor + 3, half * 2, STONE);
  for (let i = 0; i < 4; i++) k.box(c, front - 0.2 - i * 0.34, -3, 0, 0.36, floor + 3 - (i + 1) * 0.23, 3.6, '#a59c8c');
  const post = (x: number, z: number) => k.box(c, x, floor, z, 0.22, eaves - floor, 0.22, YELLOW);
  const bay = (a: Spot, b: Spot, rail: boolean) => {
    const w = span(c, a, b);
    post(a[0], a[1]);
    post(b[0], b[1]);
    k.box(w.f, 0, eaves - 0.35, -0.06, w.width, 0.35, 0.14, YELLOW);
    for (const s of [-1, 1]) {
      k.poly(w.f, BOARD, [[s * w.width / 2, eaves - 1.35, 0], [s * w.width / 2, eaves - 0.3, 0], [s * 0.05, eaves - 0.3, 0]]);
      k.beam(w.f, [s * w.width / 2, eaves - 1.4, 0.05], [0, eaves - 0.35, 0.05], 0.16, YELLOW);
    }
    if (!rail) return;
    k.box(w.f, 0, floor, -0.05, w.width, 0.85, 0.1, BOARD);
    k.box(w.f, 0, floor + 0.85, -0.04, w.width, 0.14, 0.16, YELLOW);
    k.box(w.f, 0, floor - 0.2, 0.02, w.width, 0.2, 0.14, RED);
  };
  // Corners in turn: A on the left of someone facing the bay.
  bay([front, -half], [front, -3.75], true);
  bay([front, -3.75], [front, -2], true);
  bay([front, -2], [front, 2], false);
  bay([front, 2], [front, 3.75], true);
  bay([front, 3.75], [front, half], true);
  for (const s of [-1, 1]) {
    const xs = [front, front + 1.9, front + 3.8, back];
    for (let i = 0; i < 3; i++) {
      const a: Spot = [xs[i], s * half], b: Spot = [xs[i + 1], s * half];
      if (s > 0) bay(a, b, true);
      else bay(b, a, true);
    }
  }
  const x = (front + back) / 2;
  k.box(c, x, eaves, 0, back - front + 0.9, 0.16, half * 2 + 0.9, DARK_SLATE);
  taper(k, c, x, eaves + 0.14, 0, back - front + 0.9, half * 2 + 0.9, 1.9, back - front - 3.6, half * 2 - 4.4, SLATE);
  const gate = place(c, front - 0.35, 0, -1, 0);
  k.roof(c, front + 0.8, eaves + 0.25, 0, 2.3, 2.5, 4.1, SLATE, BOARD);
  for (const s of [-1, 1]) {
    k.beam(gate, [s * 2.3, eaves + 0.05, 0.12], [0, eaves + 2.8, 0.12], 0.26, RED);
    k.beam(gate, [s * 1.95, eaves - 0.05, 0.08], [0, eaves + 2.35, 0.08], 0.16, YELLOW);
    k.beam(gate, [s * 1.2, eaves + 0.3, 0.02], [-s * 0.35, eaves + 1.95, 0.02], 0.12, YELLOW);
  }
  cross(k, gate, 0, eaves + 2.9, 0, 0.9, YELLOW);
  const door = place(c, -21.4, 0, -1, 0);
  opening(k, door, 0, floor, { w: 2.3, h: 3.4, arch: 'point', trim: YELLOW, edge: 0.2, fill: FRAME, bars: '#4d2024', grid: [1, 2], out: 0.05 });
  for (const s of [-1, 1]) opening(k, place(c, back, s * 4.3, -1, 0), 0, floor, { w: 1, h: 2.3, trim: YELLOW, edge: 0.15, fill: FRAME });
}

// The stand along the east side of J.J. Ugland Stadion: stepped seats under a long flat roof.
const CONCRETE = '#bcbcb6', STEEL = '#33383d';
function stand(k: Shapes, ground: Frame) {
  // z looks at the pitch, x runs south.
  const f = place(ground, 0, 0, -0.962, 0.274);
  const long = 80.3, front = 6.45, rear = -6.45, steps = 9, deep = 0.95, rise = 0.37, low = 1.25;
  const tread = (i: number) => front - 0.25 - i * deep, height = (i: number) => low + i * rise;
  k.box(f, 0, -3, front - 0.12, long, 3 + low, 0.24, CONCRETE);
  // Two rows of plain advertising boards along the front.
  const boards = ['#e8eae8', '#27548c', '#e8eae8', '#3f7a4c', '#e8eae8', '#232f52', '#a83b3f'];
  for (let i = 0; i < 24; i++) for (const row of [0, 1]) k.box(f, -long / 2 + (i + 0.5) * (long / 24), 0.05 + row * 0.6, front + 0.04, long / 24 - 0.12, 0.52, 0.08, boards[(i * 3 + row * 2) % boards.length]);
  // Blocks of seats from north to south: grey, three striped blue and yellow, and bare steps at the south end.
  const blocks: ReadonlyArray<readonly [number, number, readonly string[]]> = [
    [-39.9, -31.5, ['#7d8489', '#8d9398']], [-29.8, -13.2, ['#27548c', '#d9c53f']], [-11.5, 7.5, ['#27548c', '#d9c53f']],
    [9.2, 27.8, ['#27548c', '#d9c53f']], [29.5, 39.9, [CONCRETE, '#cfcfc9']],
  ];
  for (let i = 0; i < steps; i++) {
    const z = tread(i), y = height(i);
    k.quad('#a9aaa5', f(-long / 2, y, z), f(long / 2, y, z), f(long / 2, y, z - deep), f(-long / 2, y, z - deep));
    k.quad('#8f918d', f(-long / 2, y, z - deep), f(long / 2, y, z - deep), f(long / 2, y + rise, z - deep), f(-long / 2, y + rise, z - deep));
    for (const [from, to, tints] of blocks) {
      const n = Math.round((to - from) / 1.35), w = (to - from) / n;
      for (let j = 0; j < n; j++) {
        const a = from + j * w, b = a + w * 0.94, tint = tints[j % 2];
        k.quad(tint, f(a, y + 0.06, z - 0.3), f(b, y + 0.06, z - 0.3), f(b, y + 0.34, z - 0.5), f(a, y + 0.34, z - 0.5));
      }
    }
  }
  const last = tread(steps), floor = height(steps);
  // Walkway, back wall with its doorways and the two end walls.
  k.box(f, 0, floor - 0.25, (last + rear) / 2, long, 0.25, last - rear, '#9b9d99');
  k.box(f, 0, -3, rear + 0.15, long, 3 + 7.3, 0.3, CONCRETE);
  for (let x = -36; x <= 36; x += 6) {
    k.box(f, x, floor, rear + 0.34, 3.6, 2.1, 0.08, '#4b5359');
    k.box(f, x, floor + 2.5, rear + 0.34, 4.6, 0.5, 0.08, '#6d7478');
    k.box(f, x + 3, 0, rear - 0.1, 0.4, 7.4, 0.3, '#a2a39e');
    k.box(f, x, 0, rear - 0.06, 1.2, 2.2, 0.12, '#5a6167');
    k.box(f, x, 4.2, rear - 0.06, 2.4, 0.9, 0.12, '#55656f');
  }
  for (const s of [-1, 1]) {
    const x = s * (long / 2 - 0.1);
    k.poly(f, CONCRETE, [[x, -3, front], [x, low, front], [x, floor, last], [x, floor, rear], [x, -3, rear]]);
    k.poly(f, CONCRETE, [[x, floor, -3.6], [x, 7.35, -3.6], [x, 7.35, rear], [x, floor, rear]]);
  }
  // Roof: a thin dark slab, highest at the front, on a row of columns.
  const nose = 3.6, tail = rear - 0.5, w = long + 1.2;
  const slab = (up: number, tint: string) => k.quad(tint, f(-w / 2, 7.85 + up, nose), f(w / 2, 7.85 + up, nose), f(w / 2, 7.3 + up, tail), f(-w / 2, 7.3 + up, tail));
  slab(0.45, '#4a4f54');
  slab(0, '#c9cbc6');
  k.box(f, 0, 7.55, nose, w, 0.85, 0.12, STEEL);
  for (const s of [-1, 1]) k.poly(f, STEEL, [[s * w / 2, 7.85, nose], [s * w / 2, 8.3, nose], [s * w / 2, 7.75, tail], [s * w / 2, 7.3, tail]]);
  // Plain boards on the roof edge.
  for (let x = -36, i = 0; x <= 36; x += 9, i++) k.box(f, x, 7.68, nose + 0.1, i % 3 === 1 ? 5.4 : 7, 0.58, 0.06, ['#e8eae8', '#27548c', '#e8eae8', '#a83b3f'][i % 4]);
  for (let x = -39.6; x <= 39.7; x += 8.8) {
    k.beam(f, [x, floor, last - 0.3], [x, 7.6, last - 0.3], 0.24, STEEL);
    k.beam(f, [x, 7.2, last - 0.3], [x, 7.6, nose - 0.5], 0.18, STEEL);
  }
  for (let x = -39; x <= 39; x += 2.6) k.beam(f, [x, low, front - 0.15], [x, low + 0.9, front - 0.15], 0.07, '#d5d8d8');
  k.box(f, 0, low + 0.9, front - 0.15, long - 0.6, 0.08, 0.08, '#d5d8d8');
}

// Grimstad bibliotek, 2017: white boarding folded like a saw under a thin sloping roof.
const WHITE = '#eceade', FOLD = '#dedcd0', EDGE = '#f7f6f0', GLASS = '#56707c', PLINTH = '#8b8c88';
/** The outline from the data, from the south-west end by way of the harbour side. */
// The second corner is added: the roof peaks there, in the middle of the south-west end.
const P: readonly Spot[] = [[-21.6, 20.4], [-10.8, 26.2], [-2.9, 30.5], [22.9, -16.8], [0.3, -29.3], [-11, -8.3], [-12, -3.6], [-14.7, 1.1], [-11.9, 2.6]];
/** Roof height over a corner: it falls towards the north and is highest towards the south-west. */
const HIGH = [9.8, 10.5, 7.9, 7.4, 7.6, 8.7, 8.9, 9.1, 9.1];
type Face = { w: Wall; top: (x: number) => number };
function face(f: Frame, i: number): Face {
  const next = (i + 1) % P.length, w = span(f, P[i], P[next]);
  return { w, top: (x) => HIGH[i] + (HIGH[next] - HIGH[i]) * (x / w.width + 0.5) };
}
/** A flat pane on a wall with a white frame. */
function glazing(k: Shapes, f: Frame, x: number, y: number, w: number, h: number, panes = 1, z = 0) {
  k.box(f, x, y - 0.08, z + 0.03, w + 0.16, h + 0.16, 0.08, EDGE);
  for (let i = 0; i < panes; i++) k.box(f, x - w / 2 + ((i + 0.5) * w) / panes, y, z + 0.08, w / panes - 0.08, h, 0.04, GLASS);
}
/**
 * Saw teeth from x `from` to `to`: each panel swings out from the wall to the right (to the left when `flip`), and its
 * return is a tall slot of glass. Panels start at `foot`; `slit` draws the window on each, `u` running 0 to 1 across it.
 */
function folds(k: Shapes, { w, top }: Face, from: number, to: number, n: number, foot: number, slit?: (i: number) => [y: number, h: number, share: number] | undefined, flip = false) {
  const step = (to - from) / n, out = flip ? 1.3 : 0.9, f = w.f;
  for (let i = 0; i < n; i++) {
    const a = from + i * step, b = a + step;
    const x = (u: number) => a + u * step, depth = (u: number) => 0.06 + (out - 0.06) * (flip ? 1 - u : u);
    const at = (u: number, y: number, lift = 0) => f(x(u), y, depth(u) + lift);
    k.quad(WHITE, at(0, foot), at(1, foot), at(1, top(b)), at(0, top(a)));
    // The return, at the end of the panel that stands out.
    const end = flip ? a : b, side = flip ? -1 : 1, high = top(end);
    const edge = (z: number, y: number, lift = 0) => f(end + side * lift, y, z);
    const panel = (tint: string, near: number, far: number, lo: number, hi: number, lift: number) => {
      const [p, q] = flip ? [near, far] : [far, near];
      k.quad(tint, edge(p, lo, lift), edge(q, lo, lift), edge(q, hi, lift), edge(p, hi, lift));
    };
    panel(FOLD, 0.06, out, foot, high, 0);
    panel(GLASS, 0.2, out - 0.12, foot + 0.3, high - 0.5, 0.03);
    k.face(FOLD, 0.85, f(a, foot, 0.06), f(b, foot, 0.06), edge(out, foot));
    // Board joints.
    for (let u = 0.14; u < 1; u += 0.14) {
      const v = u + 0.05 / step, high = top(x(u)) - 0.1;
      k.quad('#d5d3c8', at(u, foot, 0.03), at(v, foot, 0.03), at(v, high, 0.03), at(u, high, 0.03));
    }
    const window = slit?.(i);
    if (!window) continue;
    const [y, h, share] = window, lo = (1 - share) / 2, hi = 1 - lo;
    k.quad(EDGE, at(lo - 0.02, y - 0.1, 0.09), at(hi + 0.02, y - 0.1, 0.09), at(hi + 0.02, y + h + 0.1, 0.09), at(lo - 0.02, y + h + 0.1, 0.09));
    for (const [u, v] of [[lo, lo + share * 0.62], [lo + share * 0.66, hi]]) k.quad(GLASS, at(u, y, 0.14), at(v, y, 0.14), at(v, y + h, 0.14), at(u, y + h, 0.14));
  }
}
/** The glazed ground floor with slanting white fins between the bays. */
function arcade(k: Shapes, { w }: Face, from: number, to: number, n: number) {
  const step = (to - from) / n, f = w.f;
  for (let i = 0; i < n; i++) glazing(k, f, from + (i + 0.5) * step, 0.45, step - 0.25, 2.55, 2);
  for (let i = 1; i <= n; i++) {
    const x = from + i * step;
    k.poly(f, EDGE, [[x, 0.4, 0.14], [x, 3.3, 0.14], [x, 3.3, 0.9]]);
    k.poly(f, FOLD, [[x - 0.75, 3.3, 0.16], [x, 3.3, 0.9], [x, 0.4, 0.14]]);
  }
}

function library(k: Shapes, f: Frame) {
  const faces = P.map((_, i) => face(f, i));
  for (const { w, top } of faces) {
    const a = -w.width / 2, b = w.width / 2;
    k.quad(WHITE, w.f(a, -3, 0), w.f(b, -3, 0), w.f(b, top(b), 0), w.f(a, top(a), 0));
    k.box(w.f, 0, -3, 0, w.width + 0.06, 3.35, 0.1, PLINTH);
  }
  // Roof and its thin white edge, standing out from the walls.
  const flat = P.map(([x, z]) => new T.Vector2(x, z));
  for (const tri of T.ShapeUtils.triangulateShape(flat, [])) k.face('#c3c6c4', 1, ...tri.map((i) => f(P[i][0], HIGH[i] + 0.2, P[i][1])));
  for (const { w, top } of faces) {
    const a = -w.width / 2 - 0.4, b = w.width / 2 + 0.4, p = (x: number, y: number, z: number) => w.f(x, top(Math.max(-w.width / 2, Math.min(w.width / 2, x))) + y, z);
    k.quad(EDGE, p(a, -0.12, 1.15), p(b, -0.12, 1.15), p(b, 0.32, 1.15), p(a, 0.32, 1.15));
    k.quad(EDGE, p(a, 0.32, 1.15), p(b, 0.32, 1.15), p(b, 0.24, -0.1), p(a, 0.24, -0.1));
    k.quad(FOLD, p(a, -0.12, 1.15), p(b, -0.12, 1.15), p(b, -0.05, 0), p(a, -0.05, 0));
  }
  // Rooflights along the middle of the hall.
  for (let t = -20; t <= 18; t += 6.3) {
    const x = 0.479 * t + 0.878 * -0.5, z = -0.878 * t + 0.479 * -0.5, y = 9 - ((t + 28) / 54) * 1.2;
    k.box(place(f, x, z, 0.878, 0.479), 0, y - 0.6, 0, 3.6, 1.1, 2.2, '#9fb4bd');
  }

  // Towards the harbour (south-east): blank folds with low windows, then small windows over a glazed ground floor.
  const harbour = faces[2], sea = harbour.w.width / 2;
  folds(k, harbour, -sea, 3, 5, 0.4, (i) => (i < 3 ? [1.3, 1.25, 0.6] : undefined), true);
  const rest = (sea - 3.6) / 8;
  for (let i = 0; i < 8; i++) glazing(k, harbour.w.f, 3.6 + (i + 0.5) * rest, 4.5, rest * 0.55, 0.85);
  arcade(k, harbour, 3.6, sea - 0.3, 8);

  // Towards the street (north-west): folds with a ribbon window each, over the long glazed ground floor.
  const near = faces[8], n = near.w.width / 2;
  folds(k, near, -n + 0.2, n - 0.2, 5, 3.3, () => [4.6, 1, 0.55]);
  arcade(k, near, -n + 0.3, n - 0.3, 5);
  const far = faces[4], m = far.w.width / 2;
  folds(k, far, -m + 9.5, m, 4, 3.3, () => [4.4, 0.85, 0.45]);
  arcade(k, far, -m + 9.5, m - 0.3, 4);
  for (const x of [-m + 2, -m + 4.6, -m + 7.2]) glazing(k, far.w.f, x, 1.4, 1.1, 0.8);
  for (const i of [5, 6, 7]) glazing(k, faces[i].w.f, 0, 4.4, faces[i].w.width * 0.55, 1);

  // The south-west end: level boarding, a big window high on the left and the glazed entrance to the right.
  const [left, right] = faces, l = left.w.width / 2, r = right.w.width / 2;
  for (const { w } of [left, right]) for (let y = 0.9; y < 7.7; y += 0.55) k.box(w.f, 0, y, 0.01, w.width - 0.1, 0.05, 0.05, '#d2d0c5');
  glazing(k, left.w.f, -l * 0.1, 5.5, l * 1.1, 2.3, 3, 0.02);
  glazing(k, right.w.f, r * 0.15, 0.4, r * 1.5, 3, 5, 0.02);
  k.box(right.w.f, r * 0.15, 3.55, 0.45, r * 1.6, 0.18, 0.9, EDGE);
  // North-east end, towards the town. No photograph of it: a few plain windows.
  for (const y of [1.2, 4.4]) for (const x of [-7, 0, 7]) glazing(k, faces[3].w.f, x, y, 3, 1.3, 2);
}

// The old brick library, now the Hamsun exhibition: orange-red brick, two floors of round-arched windows and
// gable ends that stand up above a red tile roof. x runs along a wall, y up, z out of it.
const BRICK = '#d0704a', BRICK_DARK = '#ad5236', BRICK_LIGHT = '#de8159', TILE = '#c96c3e', ZINC = '#929ba1', SOCLE = '#a9a8a2', SASH = '#a3bacd', OLD_GLASS = '#627a8b', OAK = '#b8692e';
const HOUSE_EAVES = 6.2, HOUSE_RIDGE = 10.5;

function arched(k: Shapes, f: Frame, x: number, y: number, w: number, h: number) {
  opening(k, f, x, y, { w, h, arch: 'round', trim: BRICK_DARK, edge: 0.2, fill: SASH, out: 0.05 });
  opening(k, f, x, y + 0.1, { w: w - 0.22, h: h - 0.22, arch: 'round', fill: OLD_GLASS, bars: SASH, grid: [1, h > 2 ? 2 : 1], out: 0.14 });
  k.box(f, x, y - 0.18, 0.1, w + 0.45, 0.16, 0.24, SOCLE);
}
/** The stepped brick frieze under an edge, from a to b on a wall. */
function dentils(k: Shapes, f: Frame, a: readonly [number, number], b: readonly [number, number]) {
  const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.42);
  k.beam(f, [a[0], a[1], 0.08], [b[0], b[1], 0.08], 0.2, BRICK_DARK);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    k.box(f, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 0.34, 0.07, 0.2, 0.28, 0.14, BRICK_DARK);
  }
}
/** A gable wall standing proud of the roof, with a pier at each corner and a block at the top. */
function parapet(k: Shapes, { f, width }: Wall) {
  const half = width / 2, shoulder = HOUSE_EAVES + 0.75, top = HOUSE_RIDGE + 0.55;
  const shape = [[-half, HOUSE_EAVES], [half, HOUSE_EAVES], [half, shoulder], [0.6, top], [-0.6, top], [-half, shoulder]] as const;
  for (const z of [0, -0.45]) k.poly(f, BRICK, shape.map(([x, y]) => [x, y, z] as const));
  shape.slice(1).forEach(([x, y], i) => {
    const [a, b] = shape[(i + 2) % shape.length];
    k.quad(ZINC, f(x, y, 0.14), f(a, b, 0.14), f(a, b, -0.5), f(x, y, -0.5));
    k.beam(f, [x, y - 0.08, 0.1], [a, b - 0.08, 0.1], 0.18, ZINC);
  });
  for (const s of [-1, 1]) {
    k.box(f, s * (half - 0.42), 0.7, -0.1, 0.84, shoulder - 0.2, 0.42, BRICK);
    k.box(f, s * (half - 0.42), shoulder + 0.5, -0.15, 0.98, 0.3, 0.75, ZINC);
    dentils(k, f, [s * (half - 0.95), shoulder - 0.45], [s * 0.6, top - 0.5]);
  }
  k.box(f, 0, top - 0.05, -0.15, 1.3, 0.45, 0.75, BRICK);
  k.box(f, 0, top + 0.4, -0.15, 1.45, 0.14, 0.85, ZINC);
}

function oldLibrary(k: Shapes, f: Frame) {
  const west: Spot = [-9.6, 5.4], north: Spot = [-1.9, -10.9], east: Spot = [9.6, -5.4], south: Spot = [1.9, 10.9];
  // Each wall as someone facing it sees it, from its left corner to its right one.
  const front = span(f, west, south), side = span(f, south, east), back = span(f, east, north), far = span(f, north, west);
  prism(k, f, [west, north, east, south], -3, HOUSE_EAVES, BRICK);
  for (const w of [front, side, back, far]) {
    k.box(w.f, 0, -3, 0.02, w.width + 0.3, 3.75, 0.24, SOCLE);
    for (const x of [-w.width / 4, w.width / 4]) opening(k, w.f, x, 0.08, { w: 0.8, h: 0.45, arch: 'round', fill: '#454647', out: 0.08 });
  }

  // Red tiles between the two gable walls.
  const along = span(f, south, east), length = along.width, half = front.width / 2;
  for (const s of [-1, 1]) {
    const eave = (x: number) => along.f(x, HOUSE_EAVES + 0.1, s > 0 ? 0.35 : -front.width - 0.35);
    const ridge = (x: number) => along.f(x, HOUSE_RIDGE, -half);
    k.quad(TILE, eave(-length / 2 + 0.3), eave(length / 2 - 0.3), ridge(length / 2 - 0.3), ridge(-length / 2 + 0.3), s > 0 ? 1 : 0.92);
  }
  k.beam(along.f, [-length / 2, HOUSE_RIDGE, -half], [length / 2, HOUSE_RIDGE, -half], 0.22, BRICK_DARK);
  k.box(along.f, 2.5, HOUSE_RIDGE - 1, -half + 0.6, 0.7, 1.8, 0.7, BRICK_DARK);
  for (const w of [side, far]) {
    k.box(w.f, 0, HOUSE_EAVES - 0.02, 0.2, w.width - 0.5, 0.26, 0.45, ZINC);
    dentils(k, w.f, [-w.width / 2 + 0.3, HOUSE_EAVES - 0.2], [w.width / 2 - 0.3, HOUSE_EAVES - 0.2]);
    for (const s of [-1, 1]) k.box(w.f, s * (w.width / 2 - 0.3), 0.7, 0.05, 0.6, HOUSE_EAVES - 0.7, 0.14, BRICK_LIGHT);
  }

  // Gable ends: five bays, the middle one blind, under four tall windows with a lower one on each side.
  for (const w of [front, back]) {
    parapet(k, w);
    for (const x of [-6, -3.6, -1.2, 1.2, 3.6, 6].map((u) => (u * w.width) / 12.75)) k.box(w.f, x, 0.7, 0.05, 0.22, HOUSE_EAVES - 0.3, 0.14, BRICK_LIGHT);
    for (const x of [-4.8, -2.4, 2.4, 4.8]) arched(k, w.f, x, 1.45, 1.15, 2.6);
    opening(k, w.f, 0, 1.45, { w: 1.15, h: 2.6, arch: 'round', trim: BRICK_DARK, edge: 0.2, fill: BRICK_DARK, out: 0.02 });
    for (const x of [-1.8, -0.6, 0.6, 1.8]) arched(k, w.f, x, 5, 0.8, 2.3);
    for (const x of [-4.8, 4.8]) arched(k, w.f, x, 5, 0.75, 1.4);
    opening(k, w.f, 0, 8.35, { w: 0.75, h: 0.75, arch: 'round', trim: BRICK_DARK, edge: 0.18, fill: OLD_GLASS, bars: SASH, grid: [1, 1], out: 0.08 });
  }

  // The street side: one window, a pair under a wide relieving arch and the oak door.
  arched(k, side.f, -3.9, 1.45, 1.25, 2.6);
  for (const x of [0.9, 2.6]) arched(k, side.f, x, 1.45, 1.05, 2.4);
  const arc = (i: number) => [1.75 - 2.05 * Math.cos((i * Math.PI) / 10), 2.9 + 2.05 * Math.sin((i * Math.PI) / 10), 0.08] as const;
  for (let i = 0; i < 10; i++) k.beam(side.f, arc(i), arc(i + 1), 0.24, BRICK_DARK);
  opening(k, side.f, 6, 0.55, { w: 1.3, h: 3.25, arch: 'round', trim: BRICK_DARK, edge: 0.22, fill: OAK, out: 0.1 });
  opening(k, side.f, 6, 2.95, { w: 1.05, h: 0.75, arch: 'round', fill: PANE, bars: OAK, grid: [2, 0], out: 0.2 });
  k.box(side.f, 6, -3, 0.5, 2.2, 3.55, 0.8, SOCLE);
  for (const x of [-5.6, -1.9, 1.9, 5.6]) arched(k, far.f, x, 1.45, 1.1, 2.5);
}

/** The library's red wooden annex, under the same orange tiles. */
function annex(k: Shapes, ground: Frame) {
  // z runs along the ridge.
  const f = place(ground, 0, 0, -0.446, 0.895);
  k.box(f, 0, -3, 0, 4.8, 5.4, 9, '#8e3a2f');
  k.roof(f, 0, 2.4, 0, 4.8, 1.7, 9, TILE, '#8e3a2f', 'z');
  for (const z of [-2.6, 2.6]) opening(k, place(f, 2.4, z, 1, 0), 0, 0.8, { w: 0.8, h: 1, trim: '#e6e3da', edge: 0.1, fill: PANE, out: 0.02 });
}

// Grimstad kulturhus: ochre boarding, raised ends, and a white ground floor with the entrance on the south-west front.
const OCHRE = '#d69f45', OCHRE_DARK = '#bb8634', CHALK = '#ecebe5', SLOPE = '#84534a', PANES = '#3c4e5a', SKY = '#90a7b2';
const HOUSE: readonly Spot[] = [[-11.7, 2.9], [-1.2, -19.4], [7.4, -15.3], [5.5, -11.3], [8.8, -9.7], [6.6, -5], [3.3, -6.6], [-2.8, 6.3], [8.9, 11.4], [2.1, 25.8], [-16.4, 17.1], [-10.1, 3.7]];
/** A white window in an ochre-dark surround, `cols` panes wide, from x `from` to `to`. */
function sash(k: Shapes, f: Frame, from: number, to: number, y: number, h: number, cols: number, rows = 1, glass = PANES) {
  const w = to - from, x = (from + to) / 2;
  k.box(f, x, y - 0.14, 0.04, w + 0.28, h + 0.28, 0.1, OCHRE_DARK);
  k.box(f, x, y - 0.05, 0.08, w + 0.1, h + 0.1, 0.08, CHALK);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) k.box(f, from + ((i + 0.5) * w) / cols, y + (j * h) / rows + 0.05, 0.12, w / cols - 0.12, h / rows - 0.1, 0.04, glass);
  }
}
/** A K for the sign, which the shared letters lack, on a wall `long` metres from x = -long / 2. */
function kay(k: Shapes, f: Frame, x: number, y: number, h: number) {
  const dot = h / 5;
  ['101', '110', '100', '110', '101'].forEach((line, r) => [...line].forEach((on, c) => {
    if (on === '1') k.box(f, x + c * dot, y + (4 - r) * dot, 0.14, dot, dot * 1.02, 0.04, CHALK);
  }));
}
/** A word in white capitals with its left end at x. A leading K is drawn by hand. */
function word(k: Shapes, f: Frame, x: number, y: number, h: number, text: string) {
  const dot = h / 5, long = (text.length * 4 - 1) * dot, rest = text.startsWith('K') ? ` ${text.slice(1)}` : text;
  // lettering() reads from the far corner, so the two spots run from right to left.
  lettering(k, f, [x + long, 0], [x, 0], y, h, rest, CHALK);
  if (text.startsWith('K')) kay(k, f, x, y, h);
}

function cultureHouse(k: Shapes, f: Frame) {
  prism(k, f, HOUSE, -3, 11, OCHRE, '#6f7274');
  // Along this wall x = metres from its west corner - 10.2.
  const front = span(f, [-16.4, 17.1], [2.1, 25.8]), w = front.f, at = (s: number) => s - front.width / 2;
  for (let y = 3.6; y < 10.9; y += 0.42) k.box(w, 0, y, 0.01, front.width, 0.045, 0.08, OCHRE_DARK);
  // Raised ends with a tiled slope facing the terrace between them.
  for (const [from, to] of [[0, 5.9], [14.9, 19.2]]) {
    const x = at((from + to) / 2), wide = to - from;
    k.box(w, x, 11, -3, wide, 1.15, 6, OCHRE);
    k.box(w, x, 12.12, -3, wide + 0.3, 0.16, 6.3, CHALK);
    k.box(w, x, 12.26, -3, wide + 0.1, 0.18, 6.1, SLOPE);
  }
  for (const y of [11.25, 11.6]) k.box(w, at(10.4), y, -0.5, 9, 0.16, 0.1, OCHRE_DARK);
  k.box(w, at(10.4), 10.95, 0.08, 9, 0.14, 0.18, CHALK);
  for (const x of [6, 8.2, 10.4, 12.6, 14.8]) k.box(w, at(x), 11, -0.55, 0.12, 0.75, 0.12, OCHRE_DARK);

  sash(k, w, at(0.95), at(2.15), 8.1, 1.2, 1, 1, SKY);
  sash(k, w, at(3.65), at(9.1), 8.1, 1.2, 4, 1, SKY);
  sash(k, w, at(11.7), at(14.5), 8.1, 1.2, 2, 1, SKY);
  sash(k, w, at(17.1), at(19.9), 8.1, 1.2, 2, 1, SKY);
  for (const [from, to] of [[5.45, 10.15], [10.75, 15.55]]) sash(k, w, at(from), at(to), 3.9, 2.2, 4, 2);
  sash(k, w, at(19.55), at(20.2), 1.4, 4.7, 1, 4);

  // White ground floor, the shop windows and the recessed entrance with its blue doors.
  k.box(w, at(7.85), -3, 0.05, 15.7, 6.35, 0.14, CHALK);
  for (const [from, to, cols] of [[0.3, 1.8, 2], [3.2, 9.7, 5]]) {
    k.box(w, at((from + to) / 2), 0.2, 0.1, to - from + 0.3, 2.45, 0.1, OCHRE_DARK);
    sash(k, place(w, 0, 0.08), at(from), at(to), 0.35, 2.15, cols, 2);
  }
  k.box(w, at(13.35), 0, 0.11, 4.6, 2.75, 0.06, '#262b30');
  for (const s of [11.5, 12.45, 14.6]) {
    k.box(w, at(s), 0.05, 0.16, 0.85, 2.3, 0.06, '#3f5c80');
    k.box(w, at(s), 0.45, 0.2, 0.6, 1.65, 0.04, PANES);
  }
  k.box(w, at(10.4), -0.2, 0.2, 0.14, 11.2, 0.14, CHALK);
  k.box(w, at(0.05), -0.2, 0.1, 0.14, 12.3, 0.14, CHALK);

  word(k, w, at(0.75), 5, 0.5, 'KULTURHUS');
  ['KINO', 'TEATER'].forEach((text, i) => word(k, w, at(16.3), 5.5 - i * 0.65, 0.42, text));

  // The other sides are in no photograph: the same boarding with plain window rows.
  walls(f, HOUSE).forEach((side, i) => {
    if (i === 9 || i === 10 || side.width < 6) return;
    const n = Math.floor(side.width / 3.4);
    for (let j = 0; j < n; j++) {
      const x = -side.width / 2 + ((j + 0.5) * side.width) / n;
      for (const y of [1, 4.4, 8.1]) sash(k, side.f, x - 0.8, x + 0.8, y, 1.3, 2);
    }
  });
}

export const landmarks: readonly Landmark[] = [
  { name: 'Grimstad kirke', at: [152, -286.2], base: 22, replaces: [416220085], reach: 27, build: church },
  { name: 'Grimstad stadion', at: [43.3, -593.7], base: 32.6, replaces: [515354679], reach: 42, build: stand },
  { name: 'Grimstad bibliotek', at: [-8.6, 67.6], base: 1.9, replaces: [540271947], reach: 34, build: library },
  { name: 'Gamle biblioteket', at: [-167.2, -325.1], base: 12.9, replaces: [437808105], reach: 14, build: oldLibrary },
  { name: 'Gamle biblioteket, uthus', at: [-170.1, -338.7], base: 13.4, replaces: [437808024], reach: 7, build: annex },
  { name: 'Grimstad kulturhus', at: [-172.7, -373.6], base: 14.3, replaces: [437807973], reach: 28, build: cultureHouse },
];
