import { MathUtils } from 'three';
import type { Frame, Kit, Point, Shapes } from './kit';
import type { Sight } from './land';
import { boulder } from './flora';
import { arch, beside, crate, end, front, hillside, INK, IRON, panel, passer, pick, placeIn, pot, prism, rail, shift, slabs, stretches, tyre, wallRun, type Spot } from './world-west-parts';

const { sin, abs } = Math, { smoothstep, lerp } = MathUtils;
/** Bands of sandstone, repeated up the cliffs. */
const STRATA = ['#c57a58', '#b7644b', '#d3906a', '#a8513f', '#c9805c', '#dca07a', '#9c4a40', '#bf6e50', '#d08a66', '#8b4040'];
const ROSE = '#d99a78', ROSE_LIGHT = '#e8b592', ROSE_DARK = '#b9704f', PLUM = '#4a2b33';

/** A repeatable unevenness from two numbers, about -1 to 1. */
const uneven = (a: number, b: number) => 0.5 * sin(a * 0.31 + b * 1.7) + 0.3 * sin(a * 0.83 - b * 0.9 + 2) + 0.2 * sin(a * 1.9 + b * 3.1);
/** Layered rock between two sets of steps. `at` gives the place `across` metres along the face, `y` metres up and `out` metres towards the viewer. */
function strata(k: Shapes, columns: readonly number[], levels: readonly number[], at: (across: number, y: number, out: number) => Point, o: { rough?: number; phase?: number } = {}) {
  const { rough = 1, phase = 0 } = o;
  const point = (c: number, l: number) => {
    const [across, y] = [columns[c], levels[l]], slab = l % 4 === 1 ? 0.55 : 0;
    return at(across, y, rough * (1.1 * uneven(across + phase, y * 0.16) + slab + 0.45 * uneven((across + phase) * 2.3, y)));
  };
  for (let c = 1; c < columns.length; c++) for (let l = 1; l < levels.length; l++) {
    const middle = (columns[c] + columns[c - 1]) / 2 + phase;
    const tint = STRATA[l % STRATA.length], shade = 0.95 + 0.08 * uneven(middle * 3, l);
    const [a, b, d, e] = [point(c - 1, l - 1), point(c, l - 1), point(c, l), point(c - 1, l)];
    k.face(tint, shade * 1.03, a, b, d);
    k.face(tint, shade * 0.96, a, d, e);
  }
}
const steps = (from: number, to: number, size: number) => { const count = Math.max(1, Math.round((to - from) / size)); return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count); };

/** Where the foot of the cliff stands, metres from the road. */
function cliffFoot(metre: number, side: number) {
  const opening = side > 0 ? 34 * smoothstep(metre, 3950, 3998) : 0;
  const ends = 7 * (1 - smoothstep(metre, 3604, 3636)) + 9 * smoothstep(metre, 4470, 4500);
  return 12.4 + opening + ends + 1.1 * sin(metre * 0.09 + side) + 0.7 * sin(metre * 0.23 - side);
}
/** Uneven beds of rock, thin seams between thick ones. */
const CLIFF_LEVELS = [-1.5, 0.9, 2.4, 2.9, 4.6, 6.6, 7.2, 9.2, 11.8, 12.4, 14.6, 17, 17.7, 20, 22.8, 23.5, 26, 29, 30, 34];
/** The cliffs rise out of the headlands and sink again at the mouth of the valley. */
const rockHeight = (metre: number) => 0.02 + 0.98 * smoothstep(metre, 3590, 3634) * (1 - 0.94 * smoothstep(metre, 4455, 4500));
/** Both walls of the gorge, with scree at their feet. */
function gorge(k: Kit, from: number, to: number, metre: number) {
  for (const side of [-1, 1]) {
    const levels = CLIFF_LEVELS, along = steps(from, to, 3.4);
    const place = (d: number, y: number, out: number) => {
      const lean = y < 8 ? y * 0.13 : 1 + (y - 8) * 0.24, foot = cliffFoot(metre + d, side), hang = 1.4 * smoothstep(y, 3, 8) * sin((metre + d) * 0.05);
      // Measured like the land itself, so the rock stays in front of it on bends.
      const f = k.ground(d, side * (foot + lean - hang - out));
      f.base.y = base(d) + y * (1 + 0.16 * sin((metre + d) * 0.041 + side)) * rockHeight(metre + d);
      return f.base;
    };
    const heights = new Map(along.map((d) => [d, beside(k, d, side * 9.5).base.y]));
    const base = (d: number) => heights.get(d) ?? 0;
    strata(k, along, levels, place, { phase: metre + side * 50 });
    // The cliff top runs back over the land behind it.
    for (let i = 1; i < along.length; i++) {
      const [a, b] = [place(along[i - 1], 34, 0), place(along[i], 34, 0)], back = (d: number) => { const f = k.ground(d, side * (cliffFoot(metre + d, side) + 2 + 24 * rockHeight(metre + d))); f.base.y = base(d) + 44 * rockHeight(metre + d); return f.base; };
      k.quad(STRATA[i % 5], a, b, back(along[i]), back(along[i - 1]), 1.02);
    }
    for (let i = 0; i < 22; i++) {
      const d = from + k.random() * (to - from), x = cliffFoot(metre + d, side) - 0.6 - k.random() * 1.8;
      rubble(k, d, side * Math.max(6.2, x * 0.86), 0.25 + k.random() * 0.75);
    }
    if (metre > 3650) for (const [start, end] of [[from, from + 38], [from + 54, to]]) slabs(k, start, end, side * 4.2, side * 8.1, ['#cf9671', '#c08361', '#dba883', '#b57655'], 0.72);
    for (let i = 0; i < 16; i++) rubble(k, from + k.random() * (to - from), side * (6 + k.random() * 3), 0.12 + k.random() * 0.22);
    for (let i = 0; i < 12; i++) sage(k, from + k.random() * (to - from), side * (5 + k.random() * 4));
  }
}
function rubble(k: Kit, along: number, x: number, size: number) {
  boulder((tint, shade, ...points) => k.face(tint === '#95807c' ? '#dca27c' : '#b5684b', shade, ...points), beside(k, along, x).base, size);
}
function sage(k: Kit, along: number, x: number) {
  const f = beside(k, along, x);
  for (let n = 0; n < 7; n++) { const a = n * 0.9 + along, r = 0.3 + k.random() * 0.25; k.poly(f, n % 2 ? '#8f9a72' : '#75855f', [[Math.cos(a) * 0.06, -0.05, 0.06], [Math.cos(a) * 0.06, -0.05, -0.06], [Math.cos(a) * r, 0.25 + r * 0.6, Math.sin(a) * r]]); }
}
/** The open valley floor after the gorge: rock shelves, terraces and small carved tombs in the far wall. */
function valleyFloor(k: Kit, from: number, to: number, metre: number) {
  for (let d = from + 3; d < to; d += 5 + k.random() * 5) rubble(k, d, 11 + k.random() * 22, 0.3 + k.random() * 1);
  for (let i = 0; i < 26; i++) sage(k, from + k.random() * (to - from), 6 + k.random() * 24);
  for (let d = from + 6; d < to - 6; d += 15 + k.random() * 7) {
    if (abs(metre + d - 4150) < 48) continue;
    // Doorways cut into the cliff.
    const f = k.ground(d, cliffFoot(metre + d, 1) + 0.2, 0.1), face = front(f), y = 1 + k.random() * 7;
    k.box(face, 0, y - 0.6, -0.8, 5, 7.4, 3.6, ROSE_DARK);
    k.box(face, 0, y, 0.9, 3.4, 5.4, 0.5, ROSE);
    panel(k, face, 0, y, 1.18, 1.5, 3, PLUM);
    for (let n = 0; n < 4; n++) k.box(face, 0, y + 5.4 + n * 0.3, 1, 3.6 - n * 0.8, 0.3, 0.5, ROSE_LIGHT);
  }
}

function trailShelter(k: Kit) {
  const f = beside(k, 0, 14.5);
  for (const x of [-1.6, 2.4]) for (const z of [-4, 0, 4]) k.pillar(f, x, -0.4, z, 0.08, x < 0 ? 2.9 : 3.5, '#7a5236', 0.07, 6);
  for (let i = 0; i < 4; i++) { const [a, b] = [-4.4 + i * 2.2, -2.2 + i * 2.2], m = (a + b) / 2; for (const [p, q, t] of [[a, m, '#f0dcb4'], [m, b, '#dcc293']] as const) k.poly(f, t, [[-2.1, 2.5 - (p === m ? 0.2 : 0), p], [-2.1, 2.5 - (q === m ? 0.2 : 0), q], [2.9, 3.1 - (q === m ? 0.2 : 0), q], [2.9, 3.1 - (p === m ? 0.2 : 0), p]]); }
  for (const [z, n] of [[-3, 3], [-2.3, 2], [2.6, 3]]) for (let i = 0; i < n; i++) { k.box(f, 1.4, 0.4 + i * 0.42, z, 0.5, 0.07, 0.5, '#a5784f'); for (const u of [-0.18, 0.18]) k.box(f, 1.4 + u, i * 0.42, z, 0.06, 0.42, 0.44, '#7a5638'); }
  k.pillar(f, 1.5, 0, 0.6, 0.35, 1.1, '#d8e0da', 0.35, 9); k.pillar(f, 1.5, 1.1, 0.6, 0.28, 0.6, '#6f9fae', 0.28, 9);
  k.box(f, 0, 0.42, 0, 0.6, 0.1, 5, '#94694a'); for (const z of [-2, 2]) k.box(f, 0, -0.2, z, 0.5, 0.62, 0.12, '#7a5236');
  passer(k, shift(f, 0.7, 0, -1)); passer(k, shift(f, -1, 0, 3.3));
}
/** The water channel the Nabataeans cut along the wall of the gorge. */
function carvedChannel(k: Kit, from: number, to: number) {
  for (const [x, h] of [[-9.6, 0.85], [-10.5, 1.05]]) wallRun(k, from, to, x, h, ROSE_DARK, ROSE_LIGHT, { thick: 0.32, step: 3 });
  const lane = steps(from, to, 3);
  for (let i = 1; i < lane.length; i++) { const p = (d: number, x: number) => { const f = beside(k, d, x); f.base.y += 0.7; return f.base; }; k.quad('#5c3a3c', p(lane[i - 1], -9.7), p(lane[i], -9.7), p(lane[i], -10.4), p(lane[i - 1], -10.4)); }
}
function niche(k: Kit) {
  const f = k.ground(0, -11.6, -0.35), face = front(f);
  k.box(f, 2.2, -1, 0, 4, 10.4, 7.4, ROSE_DARK);
  k.box(face, 0, 0.4, 0, 6, 8, 0.6, ROSE);
  for (let i = 0; i < 3; i++) k.box(face, 0, 8.4 + i * 0.4, 0, 6.4 - i * 1.5, 0.4, 0.7, ROSE_LIGHT);
  arch(k, face, 0, 1.4, 0.34, 2.6, 5, PLUM);
  for (const v of [-1, 1]) { k.box(face, v * 2, 0.4, 0.35, 0.7, 6.4, 0.35, ROSE_LIGHT); k.box(face, v * 2, 6.6, 0.4, 1, 0.4, 0.5, ROSE_LIGHT); }
  k.box(face, 0, 0.6, 0.5, 3.4, 0.7, 0.6, ROSE_LIGHT);
  k.box(face, 0, 1.3, 0.42, 0.75, 2.2, 0.24, ROSE);
}
function column(k: Shapes, g: Frame, u: number, y: number, h: number, r: number, out: number) {
  const f: Frame = (x, up, z) => g(u + x, y + up, out + z);
  k.box(f, 0, 0, 0, r * 2.7, 0.5, r * 2.7, ROSE_LIGHT);
  k.pillar(f, 0, 0.5, 0, r * 1.05, h - 2, ROSE_LIGHT, r * 0.88, 10);
  k.pillar(f, 0, h - 1.5, 0, r * 0.95, 1.1, ROSE, r * 1.5, 10);
  k.box(f, 0, h - 0.4, 0, r * 3, 0.4, r * 3, ROSE_LIGHT);
}
/** Al-Khazneh, cut into its own cliff. */
function treasury(k: Kit) {
  const f = k.ground(0, 42, 0.42), g = front(shift(f, 0, 0, 0, 0, 0.76));
  // The cliff around a deep rectangular recess.
  const wall = (from: number, to: number, low: number, high: number) => strata(k, steps(from, to, 3.2), steps(low, high, 3), (u, y, out) => g(u, y, 2.6 + out * 0.9), { phase: 300 });
  wall(-44, -14.6, -2, 47); wall(14.6, 46, -2, 47); wall(-14.6, 14.6, 38.5, 47);
  for (const v of [-1, 1]) k.quad(v < 0 ? '#8b4a42' : '#a85f4b', g(v * 14.6, -2, 3.4), g(v * 14.6, 39, 3.4), g(v * 14.6, 39, -4), g(v * 14.6, -2, -4));
  k.quad('#6d3a3a', g(-14.6, 38.5, 3.6), g(14.6, 38.5, 3.6), g(14.6, 38.5, -4), g(-14.6, 38.5, -4));
  k.quad(ROSE_DARK, g(-14.6, -2, -3.4), g(14.6, -2, -3.4), g(14.6, 39, -3.4), g(-14.6, 39, -3.4), 0.9);
  k.quad('#c98a66', g(-44, 47, 3), g(46, 47, 3), g(46, 49, -14), g(-44, 49, -14));
  // Steps and floor of the porch.
  k.box(g, 0, -2, -0.4, 26, 2.6, 6.4, ROSE_DARK);
  for (let i = 0; i < 3; i++) k.box(g, 0, -2, 3.1 + i * 0.5, 9 - i, 2.3 - i * 0.24, 0.6, ROSE);
  // Lower storey.
  k.box(g, 0, 0.6, -2.6, 25, 15.4, 1.6, ROSE);
  panel(k, g, 0, 0.6, -1.74, 9.6, 12.6, '#6d3f3f');
  k.box(g, 0, 0.6, -1.7, 4.8, 9.6, 0.3, ROSE_LIGHT);
  panel(k, g, 0, 0.7, -1.5, 3.4, 8.4, '#26181f');
  k.poly(g, ROSE_LIGHT, [[-2.6, 10.3, -1.5], [2.6, 10.3, -1.5], [0, 11.7, -1.5]]);
  for (const v of [-1, 1]) {
    k.box(g, v * 8.4, 2, -1.65, 4.2, 9.6, 0.3, ROSE_DARK);
    // Worn reliefs between the outer columns.
    k.box(g, v * 8.4, 2.4, -1.4, 3, 1, 0.6, ROSE); k.ball(g, v * 8.4, 5.2, -1.4, 1, ROSE, 1.9, 8, 5); k.ball(g, v * 8.0, 7.6, -1.4, 0.55, ROSE, 0.7, 7, 4);
  }
  for (const u of [-11.4, -6, -3, 3, 6, 11.4]) column(k, g, u, 0.6, 12.8, 0.82, 0.6);
  k.box(g, 0, 13.4, -0.4, 25.4, 1.1, 3.6, ROSE_LIGHT);
  k.box(g, 0, 14.5, -0.5, 24.8, 0.9, 3.2, ROSE);
  for (let i = 0; i < 17; i++) k.box(g, -11.4 + i * 1.425, 14.6, 1.12, 0.62, 0.66, 0.2, i % 2 ? ROSE_LIGHT : ROSE_DARK);
  k.box(g, 0, 15.4, -0.4, 25.8, 0.5, 3.9, ROSE_LIGHT);
  // The lower pediment over the four middle columns.
  const gable = (from: number, to: number, y: number, h: number, out: number, tint: string) => k.poly(g, tint, [[from, y, out], [to, y, out], [(from + to) / 2, y + h, out]]);
  gable(-7.4, 7.4, 15.9, 3, 1.5, ROSE_DARK);
  for (const v of [-1, 1]) k.beam(g, [v * 7.7, 15.9, 1.4], [0, 19.1, 1.4], 0.75, ROSE_LIGHT);
  k.ball(g, 0, 16.9, 1.5, 0.7, ROSE_LIGHT, 0.7, 8, 4);
  k.box(g, 0, 15.9, -1.4, 25, 3.4, 2, ROSE_DARK);
  k.box(g, 0, 19.2, -0.9, 25.4, 0.7, 3, ROSE_LIGHT);
  // Upper storey: two halves of a broken pediment with the round tholos between them.
  k.box(g, 0, 19.9, -3, 25, 11, 0.8, PLUM);
  for (const v of [-1, 1]) {
    k.box(g, v * 8.9, 19.9, -1.9, 6.2, 8.4, 1.6, ROSE);
    for (const u of [6.4, 11.4]) column(k, g, v * u, 19.9, 8.4, 0.6, -0.4);
    k.box(g, v * 8.9, 21.2, -1, 2.8, 5.4, 0.3, ROSE_DARK); k.ball(g, v * 8.9, 23.6, -0.9, 0.75, ROSE, 1.7, 7, 5);
    k.box(g, v * 8.9, 28.3, -1.1, 7.2, 1.3, 3, ROSE_LIGHT);
    for (let i = 0; i < 5; i++) k.box(g, v * 8.9 - 2.8 + i * 1.4, 28.5, 0.46, 0.55, 0.6, 0.2, ROSE_DARK);
    const [inner, outer] = [v * 5.3, v * 12.7];
    k.poly(g, ROSE, [[inner, 29.6, 0.3], [outer, 29.6, 0.3], [inner, 32.9, 0.3]]);
    k.quad(ROSE_LIGHT, g(outer, 29.6, 0.5), g(inner, 33.1, 0.5), g(inner, 33.1, -2.6), g(outer, 29.6, -2.6));
    k.beam(g, [outer, 29.7, 0.35], [inner, 33, 0.35], 0.6, ROSE_LIGHT);
    k.quad(ROSE_DARK, g(inner, 28.3, 0.3), g(inner, 32.9, 0.3), g(inner, 32.9, -2.6), g(inner, 28.3, -2.6));
  }
  const tholos: Frame = (x, y, z) => g(x, y, z - 1);
  k.pillar(tholos, 0, 19.9, 0, 3.6, 0.8, ROSE_LIGHT, 3.6, 14);
  k.pillar(tholos, 0, 20.7, 0, 2.3, 7.6, ROSE_DARK, 2.3, 12);
  for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI; k.pillar(tholos, Math.cos(a) * 3, 20.7, Math.sin(a) * 3, 0.42, 6.9, ROSE_LIGHT, 0.38, 8); k.box(tholos, Math.cos(a) * 3, 27.4, Math.sin(a) * 3, 1.1, 0.5, 1.1, ROSE); }
  k.box(tholos, 0, 21.2, 2.35, 1.6, 5.2, 0.3, ROSE); k.ball(tholos, 0, 23.4, 2.6, 0.6, ROSE_LIGHT, 1.7, 7, 5);
  k.pillar(tholos, 0, 27.9, 0, 3.8, 1.3, ROSE_LIGHT, 3.9, 14);
  k.pillar(tholos, 0, 29.2, 0, 4.1, 4.2, ROSE, 0.7, 14);
  k.pillar(tholos, 0, 33.4, 0, 0.9, 0.5, ROSE_LIGHT, 1.1, 10);
  k.ball(tholos, 0, 35.1, 0, 1.15, ROSE_LIGHT, 1.3, 10, 6);
  k.pillar(tholos, 0, 36.2, 0, 0.45, 0.8, ROSE, 0.7, 8);
  // An empty forecourt of swept sand, and two visitors for scale.
  for (const [d, x] of [[-8, 20], [-6.4, 20.6], [6, 17]]) passer(k, beside(k, d, x));
}
/** Worn stairs climbing into the rock on the left. */
function rockStairs(k: Kit) {
  const f = beside(k, 0, -10.4);
  for (let i = 0; i < 12; i++) k.box(f, 0.6 + (i % 3) * 0.05, -1, 4.6 - i * 0.78, 2.6 + (i % 2) * 0.2, 1.25 + i * 0.36, 0.84, i % 2 ? '#d09168' : '#c17f5a', 0.95 + ((i * 5) % 4) * 0.03);
  k.box(f, 2.2, -1, 0, 0.8, 6.6, 11, ROSE_DARK);
  k.box(f, 0.8, -1, -6, 3.4, 5.3, 2.8, '#c98a66');
  panel(k, end(f, -4.5), 0.8, 4.3, 0.04, 1.3, 2.4, PLUM);
  for (let i = 0; i < 6; i++) k.box(f, -0.85, -1, 5 - i * 1.6, 0.4, 1.7 + i * 0.7, 1.62, '#b8704f');
}
function crowstepTomb(k: Kit) {
  const f = k.ground(0, 38, 0.35), g = front(f);
  k.box(f, 5, -3, 0, 10, 17, 17, '#a85c45');
  strata(k, steps(-15, -7.2, 2.6), steps(-2, 19, 2.6), (u, y, out) => g(u, y, 0.4 + out * 0.8), { phase: 80 });
  strata(k, steps(7.2, 16, 2.6), steps(-2, 19, 2.6), (u, y, out) => g(u, y, 0.4 + out * 0.8), { phase: 80 });
  k.box(g, 0, -1, 0, 14, 12, 0.8, ROSE);
  for (const u of [-6.3, -3.2, 3.2, 6.3]) { k.box(g, u, 0, 0.5, 0.95, 8.4, 0.5, ROSE_LIGHT); k.box(g, u, 8.2, 0.55, 1.35, 0.5, 0.7, ROSE_LIGHT); }
  k.box(g, 0, 8.7, 0.5, 14.3, 0.9, 0.9, ROSE_LIGHT); k.box(g, 0, 9.6, 0.4, 13.8, 0.5, 0.6, ROSE_DARK); k.box(g, 0, 10.6, 0.5, 14.6, 0.6, 1, ROSE_LIGHT);
  for (const v of [-1, 1]) for (let i = 0; i < 5; i++) k.box(g, v * (6.5 - i * 1.25), 11.2, 0.1, 1.25, 4.6 - i * 0.85, 1.2, i % 2 ? ROSE : ROSE_LIGHT);
  k.box(g, 0, 0, 0.5, 3.4, 6.4, 0.6, ROSE_LIGHT); panel(k, g, 0, 0, 0.84, 2.2, 5.3, '#26181f'); panel(k, g, 0, 5.3, 0.84, 2.2, 0.3, PLUM);
  k.poly(g, ROSE_LIGHT, [[-2.1, 6.4, 0.82], [2.1, 6.4, 0.82], [0, 7.7, 0.82]]);
  for (let i = 0; i < 4; i++) k.box(g, 0, -1.6, 1.4 + i * 0.55, 6 - i * 0.5, 1.55 - i * 0.28, 0.6, ROSE);
}
function restTerrace(k: Kit) {
  const f = beside(k, 0, -9.9);
  k.box(f, 1, -1, 0, 3, 1.3, 7.6, '#d8a47e');
  for (const x of [-0.2, 2.2]) for (const z of [-3.4, 3.4]) k.pillar(f, x, 0.3, z, 0.07, 2.7, '#7a5236', 0.06, 6);
  k.moving(placeIn(f, 1, 3, 0), (s, o) => { for (let i = 0; i < 10; i++) s.box(o, 0, 0.12 * sin(i * 0.9), -3.45 + i * 0.77, 3.2, 0.06, 0.74, ['#e6cfa3', '#a8452f', '#e6cfa3', '#6f5a4a'][i % 4]); }, (object, seconds) => { object.rotation.z = 0.05 * sin(seconds * 1.1); });
  for (const z of [-2.4, 0, 2.4]) { k.box(f, 1.7, 0.3, z, 0.8, 0.4, 1.9, '#8f4a3b'); k.box(f, 1.7, 0.7, z, 0.8, 0.12, 1.9, '#d9b483'); }
  k.pillar(f, 0.5, 0.3, 0, 0.45, 0.35, '#a5784f', 0.45, 9);
  for (const [z, h] of [[4.6, 1.1], [5.4, 0.8], [-4.8, 1.2]]) { k.ball(f, 0.4, h * 0.45 - 0.1, z, h * 0.42, '#b5613f', h * 0.52, 9, 5); k.pillar(f, 0.4, h * 0.82, z, h * 0.17, h * 0.2, '#b5613f', h * 0.24, 8); }
  passer(k, shift(f, -1.2, 0, 1.4), 0.4);
}
function serviceYard(k: Kit) {
  const f = beside(k, 0, 17), stone = '#d8a47e';
  wallRun(k, -8, 9, 20.5, 2.6, stone, ROSE_LIGHT);
  for (const z of [-7.5, 7.5]) for (let i = 0; i < 2; i++) k.box(f, 0.5 + i * 2.4, -0.6, z, 2.4, 2.9, 0.6, stone, 0.95 + i * 0.05);
  k.box(f, 3.3, 0, 4.2, 0.2, 2.4, 3, '#7a5236'); for (let i = 0; i < 5; i++) k.box(f, 3.16, 0.1, 3 + i * 0.6, 0.1, 2.3, 0.5, '#94694a', 0.92 + (i % 2) * 0.1);
  const truck = beside(k, -1.5, 14.6, 0.25);
  k.box(truck, 0, 0.62, 0, 1.9, 0.28, 5.6, '#3d4346');
  k.box(truck, 0, 0.75, -1.9, 1.9, 1.05, 1.7, '#e3cfa0'); k.box(truck, 0, 1.8, -1.7, 1.75, 0.75, 1.2, '#3a4c52'); k.box(truck, 0, 2.5, -1.7, 1.85, 0.14, 1.35, '#e3cfa0');
  k.box(truck, 0, 0.9, 0.95, 2.1, 0.16, 3.7, '#94694a'); for (const x of [-1, 1]) k.box(truck, x, 1.05, 0.95, 0.09, 0.42, 3.7, '#a5784f');
  for (const x of [-0.85, 0.85]) for (const z of [-1.8, 1.7]) tyre(k, truck, x, 0.45, z, 0.45);
  for (const [z, h] of [[0, 0.8], [1.2, 1.1], [2.2, 0.7]]) crate(k, truck, 0, 1.06, z, 1.5, h, 0.9); k.box(truck, 0, 2.18, 1.2, 1.6, 0.04, 0.1, INK);
  tyre(k, shift(f, 2, 0, -4), 0, 0.45, 0, 0.45);
  for (const z of [-5, -5.9]) pot(k, f, 1, z, { leaf: '#75855f' });
  // Flat-roofed houses of the village at the mouth of the valley.
  hillside(k, -36, 46, 1, 25, 42, ['#e0b48c', '#d49a74', '#eccba4'], ['#b9704f'], { rows: 2, flat: true, glass: PLUM });
  rail(k, -40, 44, 9.6, 0.15, 0.35, ROSE_LIGHT);
}
/** A tall split fin standing just off the wall. */
function sandstoneFin(k: Kit) {
  const f = beside(k, 0, 15.5, 0.3);
  for (const [z, w, h, tint, lean] of [[-3.8, 5.6, 24, 1, 0.5], [1.2, 5, 30, 3, 0.62], [6.2, 4.6, 19, 6, 0.55]] as const) {
    const plan: Spot[] = [[-1.4, z - w / 2], [4, z - w / 2 + 0.4], [4.6, z + w / 2], [-0.6, z + w / 2 - 0.3]];
    for (let i = 0; i < 9; i++) prism(k, f, plan.map(([x, y]): Spot => [x + i * lean * 0.35, z + (y - z) * (1 - i * 0.07)]), -1 + (i * h) / 9, h / 9 + 0.05, STRATA[(i + tint) % STRATA.length], 0.95);
  }
}

export const petraSights: Sight[] = [
  ...stretches('Gorge walls', 3592, 4500, gorge),
  ...stretches('Valley floor', 4000, 4440, valleyFloor),
  { name: 'Trail shelter', at: 3645, build: trailShelter },
  { name: 'Carved channel', at: 3760, build: (k) => carvedChannel(k, -46, 40) },
  { name: 'Sandstone fin', at: 3860, build: sandstoneFin },
  { name: 'Carved channel, upper part', at: 3870, build: (k) => carvedChannel(k, -46, 46) },
  { name: 'Carved niche', at: 3945, build: niche },
  { name: 'Treasury', at: 4150, build: treasury },
  { name: 'Rock stairs', at: 4160, build: rockStairs },
  { name: 'Crowstep tomb', at: 4260, build: crowstepTomb },
  { name: 'Rest terrace', at: 4360, build: restTerrace },
  { name: 'Service yard', at: 4450, build: serviceYard },
];
