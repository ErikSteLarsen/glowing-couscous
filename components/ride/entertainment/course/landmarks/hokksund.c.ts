import type { Frame, Shapes } from '../kit';
import type { Landmark } from '../town-landmark';
import { block, panel, railing, rect, ribbon, track, walls } from '../drammen-new-parts';
import { ROAD } from '../road';

/** Eiker videregående skole and Hokksund bru. The Kingdom Hall keeps its house from the map: there is no photograph of it. */

type Corner = readonly [number, number];

const SCHOOL: readonly Corner[] = [[-8.1, -5.8], [-16.3, -2.2], [-24.8, -23.4], [-42.1, -16.5], [-37.2, -4.4], [-39.4, -3.5], [-33.5, 11], [-31.4, 10.2], [-20.8, 36.4], [-15.9, 34.4], [-13.2, 41.2], [-20.3, 44.1], [-12.7, 62.7], [-2.7, 58.7], [-1.3, 61.9], [6.2, 58.9], [4.9, 55.6], [5.9, 55.2], [-1.6, 36.5], [-7.7, 39], [-9.4, 34.6], [-6.3, 33.4], [-7.3, 30.9], [-3.6, 29.4], [-11.2, 10.7], [-8.8, 9.7], [-8, 11.5], [17.8, 1.1], [17, -0.7], [21.8, -2.6], [23.8, 2.5], [47.7, -7.2], [46.1, -11.1], [47.3, -11.6], [42.4, -23.7], [41.2, -23.2], [38.7, -29.6], [42.5, -31.2], [40.9, -35.1], [37.1, -33.5], [35.5, -37.5], [6.5, -25.8], [2.8, -35.1], [9.2, -37.7], [5.4, -47.1], [-10.3, -40.8], [-2.9, -22.4], [-0.7, -23.2], [0, -21.5], [-1, -21], [-0.2, -18.9], [0.9, -19.3], [1.6, -17.4], [-10.8, -12.4]];
const EAVES = 7.7;
const CONCRETE = '#8b7b6c', GREY = '#948b7d', FASCIA = '#dcdcd4', GLASS = '#46606e', FRAME = '#e4e4dc', BROWN = '#5c382e', INK = '#24262a';

/** A wall of the school, read from outside: it runs from right to left, so metres are counted from the right end. */
function wall(i: number) {
  const from = SCHOOL[(i + 1) % SCHOOL.length], to = SCHOOL[i];
  return { from, to, long: Math.hypot(to[0] - from[0], to[1] - from[1]) };
}
function patch(k: Shapes, f: Frame, i: number, a: number, b: number, y: number, h: number, tint: string, out = 0.08, shade = 1) {
  const { from, to } = wall(i);
  panel(k, f, from, to, a, b, { y, h }, tint, out, shade);
}
/** A point `s` metres along a wall and `out` metres in front of it. */
function onWall(i: number, s: number, y: number, out: number): [number, number, number] {
  const { from, to, long } = wall(i), x = (to[0] - from[0]) / long, z = (to[1] - from[1]) / long;
  return [from[0] + x * s + z * out, y, from[1] + z * s - x * out];
}
/** A band standing proud of a wall, with its underside and top. */
function ledge(k: Shapes, f: Frame, i: number, a: number, b: number, y: number, h: number, out: number, tint: string) {
  patch(k, f, i, a, b, y, h, tint, out);
  for (const up of [y, y + h]) k.quad(tint, f(...onWall(i, a, up, 0)), f(...onWall(i, b, up, 0)), f(...onWall(i, b, up, out)), f(...onWall(i, a, up, out)), up === y ? 0.75 : 1.05);
  for (const s of [a, b]) k.quad(tint, f(...onWall(i, s, y, 0)), f(...onWall(i, s, y, out)), f(...onWall(i, s, y + h, out)), f(...onWall(i, s, y + h, 0)), 0.9);
}
/** A long band of glass cut into panes by pale posts. */
function glazing(k: Shapes, f: Frame, i: number, a: number, b: number, y: number, h: number, pane: number, post = FRAME) {
  if (b - a < 0.8) return;
  patch(k, f, i, a - 0.1, b + 0.1, y - 0.12, h + 0.24, post, 0.07);
  const n = Math.max(1, Math.round((b - a) / pane)), step = (b - a) / n;
  for (let j = 0; j < n; j++) patch(k, f, i, a + j * step + 0.07, a + (j + 1) * step - 0.07, y, h, GLASS, 0.14, 0.92 + (j % 3) * 0.06);
}

const GLYPHS: Record<string, string> = { E: '111100110100111', I: '111010010010111', K: '101101110101101', R: '110101110101101', C: '011100100100011' };
/** Capitals `h` metres high from `left` metres (counted from the right end) towards the left end of the wall seen. */
function letters(k: Shapes, f: Frame, i: number, left: number, y: number, h: number, text: string, tint: string, out = 0.16) {
  const dot = h / 5;
  [...text].forEach((letter, n) => {
    for (let row = 0; row < 5; row++) for (let c = 0; c < 3; c++) {
      if (GLYPHS[letter][row * 3 + c] !== '1') continue;
      const s = left - (n * 4 + c) * dot;
      patch(k, f, i, s - dot * 1.02, s, y + (4 - row) * dot, dot * 1.02, tint, out);
    }
  });
}

/** The southern block, "C": brown concrete between dark red ledges, and the timber-clad box in front. */
function south(k: Shapes, f: Frame) {
  const sides = [8, 9, 10, 11, 12, 15, 16, 17, 18, 19, 20, 21, 22];
  for (const i of sides) {
    const { long } = wall(i);
    ledge(k, f, i, 0, long, 6, 0.55, i === 12 || i === 17 ? 0.55 : 0.2, BROWN);
    if (long < 3) continue;
    ledge(k, f, i, 0, long, 2, 0.5, i === 12 || i === 17 ? 0.6 : 0.2, BROWN);
    glazing(k, f, i, 0.6, long - 0.6, 0.35, 1.5, 2.4, BROWN);
    glazing(k, f, i, 0.6, long - 0.6, 5.2, 0.68, 2, BROWN);
    if (i !== 12) glazing(k, f, i, 0.6, long - 0.6, 3.1, 1.3, 2, BROWN);
  }
  // The front: the white shield with its blue lion, the school's name and the letter of the wing.
  const front = 12, { long } = wall(front), shield = long * 0.84;
  k.poly(f, '#f2f3ee', ([[-0.75, 4.95], [0.75, 4.95], [0.75, 3.75], [0, 2.9], [-0.75, 3.75]] as const).map(([s, y]) => onWall(front, shield + s, y, 0.14)));
  for (const [s, y, w, h] of [[-0.1, 3.55, 0.45, 0.85], [-0.35, 4.3, 0.45, 0.4], [0.3, 3.95, 0.25, 0.7], [-0.45, 3.45, 0.25, 0.25], [0.2, 3.4, 0.3, 0.2]]) patch(k, f, front, shield + s - w / 2, shield + s + w / 2, y, h, '#2558a6', 0.18);
  letters(k, f, front, shield - 1.15, 3.75, 0.85, 'EIKER', INK);
  for (const [y, w] of [[4.22, 1.5], [3.8, 1.1]]) patch(k, f, front, shield - 4.55 - w, shield - 4.55, y, 0.26, INK, 0.16);
  patch(k, f, front, 1.7, 2.7, 3.55, 1.05, '#f2f3ee', 0.14);
  letters(k, f, front, 2.4, 3.75, 0.65, 'C', INK, 0.2);

  // The timber box: boards laid flat, in three browns, under a deep dark brim.
  for (const i of [13, 14]) {
    const w = wall(i).long;
    for (let n = 0; n < 24; n++) patch(k, f, i, 0, w, n * 0.27, 0.24, ['#93633f', '#7d5236', '#a37048'][(n * 7) % 3], 0.1);
    ledge(k, f, i, -0.2, w + 0.2, 6.55, 1.2, 0.6, BROWN);
  }
  // The plant room on the roof with its two pipes.
  block(k, f, rect(-10, 46, 10, 10, -0.38), EAVES, 10.4, '#5a403a', '#4d3833');
  block(k, f, rect(-10, 46, 10.8, 10.8, -0.38), 10.4, 10.8, BROWN, '#4d3833');
  block(k, f, rect(-11, 45, 7.5, 7, -0.38), 10.8, 11.8, '#5a403a', '#4d3833');
  for (const x of [-12.2, -10.8]) k.pillar(f, x, 11.8, 45.6, 0.36, 1.5, '#8a5a50');
}

/** The two-storey middle wing "D", with its ribbon of windows over the dark sheltered ground floor. */
function middle(k: Shapes, f: Frame) {
  const i = 26, { long } = wall(i);
  patch(k, f, i, 0.2, long - 0.2, 0, 3.3, '#3d3a37', 0.07);
  glazing(k, f, i, long - 6.5, long - 2.2, 0.1, 2.5, 1.1, '#9a9a94');
  for (let s = 2.6; s < long - 8; s += 4.2) patch(k, f, i, s, s + 2.6, 0.7, 1.7, '#554b42', 0.11);
  ledge(k, f, i, 0, long, 3.3, 0.35, 0.9, '#b8b6ae');
  for (let s = 0.5; s < long; s += 5.3) k.beam(f, onWall(i, s, 0, 0.75), onWall(i, s, 3.35, 0.75), 0.18, FRAME);
  glazing(k, f, i, 0.5, long - 0.5, 4.45, 1.6, 1.45);
  ledge(k, f, i, 0, long, 6.45, 1.3, 0.35, FASCIA);
  // The sign by the main entrance and the letter of the wing.
  patch(k, f, i, long - 6.2, long - 1.4, 3.75, 0.65, '#f2f3ee', 0.95);
  letters(k, f, i, long - 2.2, 3.86, 0.42, 'EIKER', INK, 0.99);
  patch(k, f, i, long - 2.05, long - 1.6, 3.83, 0.48, '#2558a6', 0.99);
  patch(k, f, i, long * 0.42, long * 0.42 + 0.8, 3.7, 0.7, '#f2f3ee', 0.95);
}

/** The eastern wing "E": two rows of windows and a blind end towards the east. */
function east(k: Shapes, f: Frame) {
  const i = 30, { long } = wall(i);
  for (const y of [1.55, 4.45]) glazing(k, f, i, 4.8, long - 0.9, y, 1.55, 1.45);
  ledge(k, f, i, 0, long, 6.45, 1.3, 0.35, FASCIA);
  ledge(k, f, i, 0, long, 0, 0.5, 0.15, '#6f6a63');
  patch(k, f, i, long - 1.9, long - 0.9, 3.35, 0.8, '#f2f3ee', 0.14);
  letters(k, f, i, long - 1.15, 3.48, 0.55, 'E', INK, 0.2);
}

function school(k: Shapes, f: Frame) {
  walls(k, f, SCHOOL.slice(8, 24), -3, EAVES, CONCRETE);
  SCHOOL.forEach((p, i) => {
    if (i >= 8 && i < 23) return;
    walls(k, f, [p, SCHOOL[(i + 1) % SCHOOL.length]], -3, EAVES, GREY);
  });
  block(k, f, SCHOOL, EAVES - 0.02, EAVES, GREY, '#6d6b69');
  south(k, f);
  middle(k, f);
  east(k, f);
  // The other walls, towards the yards behind.
  SCHOOL.forEach((_, i) => {
    const { long } = wall(i);
    if ((i >= 8 && i <= 22) || i === 26 || i === 30) return;
    ledge(k, f, i, 0, long, 6.85, 0.9, 0.18, FASCIA);
    if (long < 3.5) return;
    for (const y of [1.2, 4.45]) glazing(k, f, i, 0.8, long - 0.8, y, 1.5, 1.7);
  });
  // The flagpole on the lawn.
  k.pillar(f, 7.6, 0, 65, 0.1, 11, '#eef0ee', 0.06, 6);
}

/** The bridge's own frame: metres east and south of the landmark, height above the water. */
type Spot = readonly [number, number, number];
/** A straight line split into pieces, with heights read from the measured deck. */
function run(points: readonly Spot[], step = 8): number[][] {
  return points.slice(1).flatMap((b, i) => {
    const a = points[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    return Array.from({ length: n + (i === points.length - 2 ? 1 : 0) }, (_, j) => a.map((v, c) => v + (b[c] - v) * (j / n)));
  });
}
const DECK: readonly Spot[] = [[-80.8, 75.1, 7.2], [-56.5, 52.8, 7.6], [-26.1, 24.8, 8], [4.3, -3.1, 7.7], [34.9, -30.8, 7.2], [65.5, -58.5, 6.9], [90, -80.7, 6.7]];
const RAMP: readonly Spot[] = [[-87.8, 69.4, 4.9], [-80.7, 63.7, 4.9], [-73.8, 57.8, 5.6], [-66.9, 51.9, 7.3], [-58.9, 48.7, 7.6]];
const APPROACH: readonly Spot[] = [[-93.8, 78.7, 7.2], [-86.4, 73.2, 7.2], [-72.5, 61.1, 7.3], [-58.9, 48.7, 7.6]];
/** Metres along the deck to the abutments and to the piers between them. */
const BANKS = [13, 196] as const, PIERS = [36, 76, 116, 156];
const STEEL = '#4f5654', RIB = '#737a77', BLACK = '#2b2f33', STONE = '#aaa69c', GALV = '#b9bdbc';

function bridge(k: Shapes, f: Frame) {
  const t = track(run(DECK), [0, 0]);
  const at = (s: number, u: number, y: number) => f(...t.spot(s, u, y));
  // Road, pavements and the pale edge beams.
  ribbon(k, f, t, ROAD.asphalt, [[-3.4, 0.02], [3.4, 0.02]]);
  for (const v of [-1, 1]) {
    ribbon(k, f, t, '#aca79d', [[v * 3.4, 0.02], [v * 3.4, 0.16], [v * 5.1, 0.16]]);
    ribbon(k, f, t, STONE, [[v * 5.1, 0.18], [v * 5.1, -0.42], [v * 4, -0.42]]);
    railing(k, f, t, () => v * 5, BLACK, { base: 0.16, h: 1.15, rails: [0.2], gap: 2.4 });
    // Thin upright bars between the posts.
    for (let s = 0.8; s < t.length; s += 0.8) k.quad(BLACK, at(s, v * 5, 0.4), at(s + 0.07, v * 5, 0.4), at(s + 0.07, v * 5, 1.25), at(s, v * 5, 1.25));
  }
  for (let s = 1; s < t.length - 4; s += 8) k.quad('#d9a83a', at(s, -0.07, 0.04), at(s + 4, -0.07, 0.04), at(s + 4, 0.07, 0.04), at(s, 0.07, 0.04));
  // Two deep plate girders with their upright stiffeners, between the abutments.
  const span = track(run([BANKS[0], 36, 76, 116, 156, BANKS[1]].map((s): Spot => {
    const [x, y, z] = t.spot(s, 0, 0);
    return [x, z, y];
  }), 10), [0, 0]);
  for (const v of [-4, 4]) {
    ribbon(k, f, span, STEEL, [[v, -0.42], [v, -2.4]]);
    ribbon(k, f, span, RIB, [[v - 0.25, -2.4], [v + 0.25, -2.4]]);
    for (let s = 1; s < span.length; s += 2.6) k.beam(f, span.spot(s, v * 1.03, -2.4), span.spot(s, v * 1.03, -0.42), 0.16, RIB);
  }
  ribbon(k, f, span, '#555a59', [[-4, -1.5], [4, -1.5]]);
  // Stout concrete piers with rounded noses, standing in the river.
  for (const s of PIERS) {
    const ring = [[-1.3, -3.6], [0, -5.2], [1.3, -3.6], [1.3, 3.6], [0, 5.2], [-1.3, 3.6]];
    const low = -4 - t.height(s), top = -2.4;
    ring.forEach(([a, u], n) => {
      const [b, w] = ring[(n + 1) % ring.length];
      k.quad('#8f8b81', at(s + a, u, low), at(s + b, w, low), at(s + b, w, top), at(s + a, u, top), n % 2 ? 0.92 : 1);
      k.face(STONE, 1, at(s, 0, top), at(s + a, u, top), at(s + b, w, top));
    });
  }
  // The abutments and the concrete walls of the approaches. The southern one has a brick-lined passage in its side.
  for (const [a, b] of [[0, BANKS[0]], [BANKS[1], t.length]]) {
    const deep = (s: number) => -t.height(s) - 2.5;
    for (const v of [-4.9, 4.9]) k.quad('#9d998f', at(a, v, deep(a)), at(b, v, deep(b)), at(b, v, -0.42), at(a, v, -0.42));
    for (const s of [a, b]) k.quad('#8f8b81', at(s, -4.9, deep(s)), at(s, 4.9, deep(s)), at(s, 4.9, -0.42), at(s, -4.9, -0.42));
  }
  k.quad('#9a5f45', at(4, -4.98, -5), at(11.5, -4.98, -5), at(11.5, -4.98, -2.3), at(4, -4.98, -2.3));
  k.quad('#3a2e29', at(5.5, -5.05, -5), at(10, -5.05, -5), at(10, -5.05, -2.8), at(5.5, -5.05, -2.8));
  // Lamps inside the parapet and the four flagpoles at the ends.
  for (let s = 20; s < t.length; s += 44) {
    k.beam(f, t.spot(s, 4.7, 0), t.spot(s, 4.7, 9), 0.17, '#4a5054', 0.11);
    k.beam(f, t.spot(s, 4.7, 9), t.spot(s, 3.4, 9.15), 0.1, '#4a5054');
    k.beam(f, t.spot(s, 3.5, 9.12), t.spot(s, 2.8, 9.15), 0.22, '#e9ecea');
  }
  for (const s of [BANKS[0], BANKS[1]]) for (const u of [-5.3, 5.3]) k.beam(f, t.spot(s, u, -0.4), t.spot(s, u, 10), 0.14, '#eef0ee', 0.07);

  // The pavement on top of the southern approach, on the side of the footbridge.
  const terrace = track(run(APPROACH, 7), [0, 0]);
  ribbon(k, f, terrace, '#aca79d', [[-1.4, 0.1], [1.4, 0.1]]);
  ribbon(k, f, terrace, '#9d998f', [[-1.4, 0.1], [-1.4, -1.1], [1.4, -1.1]]);
  railing(k, f, terrace, () => -1.35, BLACK, { h: 1.1, rails: [0.2, 0.6], gap: 2 });

  // The light steel footbridge: a slim truss that climbs from the bank to the pavement, and goes on to the first pier.
  const ramp = track(run([...RAMP, [t.spot(36, -6.2, 0)[0], t.spot(36, -6.2, 0)[2], t.height(36)]], 3), [0, 0]);
  ribbon(k, f, ramp, '#5f6466', [[-1.3, 0.08], [1.3, 0.08]]);
  for (const v of [-1.4, 1.4]) {
    ribbon(k, f, ramp, GALV, [[v, 0.16], [v, -0.14]]);
    railing(k, f, ramp, () => v, GALV, { base: 0.08, h: 1.1, rails: [0.35, 0.7], gap: 2 });
    const depth = 1.7, bay = 2.8;
    for (let s = 0; s + bay <= ramp.length; s += bay) {
      k.beam(f, ramp.spot(s, v, -depth), ramp.spot(s + bay, v, -depth), 0.2, GALV);
      k.beam(f, ramp.spot(s, v, -0.1), ramp.spot(s + bay / 2, v, -depth), 0.13, GALV);
      k.beam(f, ramp.spot(s + bay / 2, v, -depth), ramp.spot(s + bay, v, -0.1), 0.13, GALV);
    }
  }
  k.beam(f, [-80.7, -2.5, 63.7], [-80.7, 4.8, 63.7], 0.9, STONE);
}

export const landmarks: readonly Landmark[] = [
  { name: 'Eiker videregående skole', at: [-314.3, -291.3], base: 9.2, replaces: [498018229], reach: 67, build: school },
  // The bridge's own outline, and the drawn roads and paths that lie on it.
  { name: 'Hokksund bru', at: [65.3, -335.9], base: 1.8, replaces: [766794174, 850244647, 766794167, 766794173, 436668683, 887926136], reach: 125, build: bridge },
];
