import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import { hull } from './riverside-boats';
import {
  arch, bench, beside, bollard, cafeTable, CHALK, crate, cue, end, floating, front, hillside, hip, INK, IRON, lamp, link, merlons, onWater, panel, passer, pick, placeIn, plant, pot,
  prism, quay, rail, shift, stoneSeat, stretches, strip, terrace, townhouse, wallFrame, wallRun, type House, type Spot,
} from './world-west-parts';

const LIOZ = '#f0dfbf', LIOZ_SHADE = '#d9c4a0', TILE = '#b9553a', CALCADA = '#e2d2b4', BASALT = '#59595c';
const WALLS = ['#f3dfb8', '#e9b679', '#d98d6c', '#f6eddb', '#a9c3c4', '#e8c8a6', '#7fa3b5', '#efd08c'];
const ROOFS = ['#b9553a', '#c4664a', '#a84a35'];
/** Front of the houses and centre of the tram line, metres left of the road. */
const STREET = -16.5, TRAM = -11.2;
/** River edge of the quay. */
const EDGE = 17;
const promenade = { paving: CALCADA, wall: '#c9b492', cap: '#efe0c2' };

const cityHouse = (k: Kit) => (i: number): House => ({
  w: 6.5 + k.random() * 2.5, h: 9.5 + k.random() * 4, storeys: 3 + Number(k.random() < 0.45), columns: 2 + (i % 2), wall: WALLS[(i * 3 + Math.floor(k.random() * 3)) % WALLS.length],
  roof: pick(k, ROOFS), shape: 'eaves', balconies: i % 3 !== 1, shop: i % 3 === 0 ? pick(k, ['#3f6a58', '#a8452f', '#e8d3a5', '#2f5a72']) : undefined,
  door: pick(k, ['#2f5a55', '#7a3b2e', '#33485a']), dormers: k.random() < 0.4 ? 2 : 0,
});

/** The river terrace, the street with its tram line, and the old town climbing the hill behind. */
function cityStretch(k: Kit, from: number, to: number, metre: number) {
  const on = quay(k, from, to, EDGE, promenade);
  const at = (d: number) => metre + d;
  strip(k, from, to, -6.4, -16.6, CALCADA);
  // Grey setts between the asphalt and the kerbs.
  for (const side of [-1, 1]) for (const [near, far] of [[3.8, 5], [5, 6.4]]) strip(k, from, to, side * near, side * far, near < 5 ? '#aa9b88' : '#b5a590', 0.1, 2);
  // Bands of darker stone across the river terrace.
  for (let d = Math.ceil(at(from) / 7) * 7 - metre; d < to; d += 7) {
    const f = on(d + 3.5, 11.8);
    k.box(f, 0, -0.1, 0, 10.2, 0.135, 0.34, '#cbb898');
  }
  rail(k, from, to, -6.4, 0.08, 0.3, '#c9b594');
  for (const x of [TRAM - 0.72, TRAM + 0.72]) rail(k, from, to, x, 0.18, 0.1, '#6c6a68');
  // The black and white wave pavement.
  let last: ReturnType<typeof beside>[] | null = null;
  for (let d = from; d <= to + 0.01; d += 1) {
    const middle = -8.1 + 0.55 * Math.sin((at(d) * 2 * Math.PI) / 7), next = [beside(k, d, middle - 0.24), beside(k, d, middle + 0.24)];
    if (last) k.quad(BASALT, last[0](0, 0.23, 0), last[1](0, 0.23, 0), next[1](0, 0.23, 0), next[0](0, 0.23, 0));
    last = next;
  }
  for (let d = Math.ceil(at(from) / 7) * 7 - metre; d < to; d += 7) bollard(k, on(d, 11 + (EDGE - 11.6)));
  for (let d = Math.ceil(at(from) / 28) * 28 - metre; d < to; d += 28) {
    if (at(d) > 60 && at(d) < 860) lamp(k, on(d, 8.2), { arms: 2 });
    if (at(d) > 880) continue;
    const bank = on(d + 11, 13.6);
    stoneSeat(k, bank);
    pot(k, bank, 0, 2.2, { ball: true, h: 1.5 });
    // A low bed of clipped box and lavender between the lamps.
    for (let n = 0; n < 5; n++) {
      const bed = on(d + 9 + n * 2, 9);
      k.box(bed, 0, -0.1, 0, 1.7, 0.42, 2.02, LIOZ);
      k.box(bed, 0, 0.2, 0, 1.35, 0.5, 2.02, '#547650', 0.95 + (n % 2) * 0.08);
      for (let i = 0; i < 7; i++) k.poly(bed, i % 2 ? '#8d7fae' : '#a796bf', [[-0.55 + (i % 3) * 0.5, 0.68, -0.85 + i * 0.28], [-0.35 + (i % 3) * 0.5, 0.68, -0.85 + i * 0.28], [-0.45 + (i % 3) * 0.5, 1.12, -0.85 + i * 0.28]]);
    }
    if (k.random() < 0.6) passer(k, on(d + 16, 14.5 + k.random()));
  }
  // Overhead wire for the tram.
  if (metre < 850) for (let d = Math.ceil(at(from) / 34) * 34 - metre; d < to; d += 34) {
    const post = beside(k, d, -14);
    k.pillar(post, 0, 0, 0, 0.11, 6.4, IRON, 0.07, 6);
    k.beam(post, [0, 6, 0], [-2.8, 6.2, 0], 0.06, IRON);
  }
  if (metre < 850) rail(k, from, to, TRAM, 6.1, 0.035, IRON, 8);
  hillside(k, from, to, -1, 33, 76, WALLS, ROOFS, { rows: 5 });
}

function tram(s: Shapes, f: Frame) {
  const yellow = '#edb32f', cream = '#fbeccb';
  s.box(f, 0, 0.55, 0, 2.3, 0.35, 9.4, IRON);
  for (const z of [-2.2, 2.2]) for (const v of [-0.4, 0.4]) s.box(f, 0, 0.15, z + v * 1.6, 1.6, 0.5, 0.7, '#3c3a3c');
  const plan: Spot[] = [[-1.3, -3.9], [-0.75, -5], [0.75, -5], [1.3, -3.9], [1.3, 3.9], [0.75, 5], [-0.75, 5], [-1.3, 3.9]];
  prism(s, f, plan, 0.8, 1.05, yellow);
  prism(s, f, plan.map(([x, z]): Spot => [x * 0.97, z * 0.99]), 1.85, 0.95, '#3a4c52');
  prism(s, f, plan, 2.75, 0.3, yellow);
  prism(s, f, plan.map(([x, z]): Spot => [x * 1.07, z * 1.03]), 3.05, 0.22, cream, 0.9);
  prism(s, f, plan.map(([x, z]): Spot => [x * 0.66, z * 0.86]), 3.25, 0.26, cream, 0.9);
  for (const v of [-1, 1]) {
    for (let i = 0; i <= 5; i++) s.box(f, v * 1.29, 1.8, -3.8 + i * 1.52, 0.08, 1, 0.16, cream);
    s.box(f, v * 1.32, 1.75, 0, 0.06, 0.1, 7.8, cream);
    s.box(f, v * 1.32, 0.95, 0, 0.04, 0.07, 7.6, CHALK);
    for (const u of [-0.74, 0, 0.74]) s.box(f, u, 1.8, v * 4.97, 0.1, 1, 0.12, cream);
  }
  s.glow(() => s.pillar((x, y, z) => f(x, 1.3 + z, 5.03 + y), 0, 0, 0, 0.2, 0.09, '#fff1c2', 0.2, 10));
  s.box(f, 0, 0.55, 5.05, 1.7, 0.22, 0.22, IRON);
  s.box(f, 0, 2.82, 5.05, 1.1, 0.24, 0.06, INK);
  s.beam(f, [0, 3.5, 0.5], [0, 5.9, 3], 0.05, IRON);
}

function launch(s: Shapes, f: Frame) {
  hull(s, f, 14, 3.6, 1.35, INK, '#a97b52', '#d9a441');
  s.box(f, 0, 1.1, 1.2, 2.5, 1, 6, '#f4e8d0');
  s.box(f, 0, 2.1, 0, 2.2, 1.35, 2.6, '#cf9238');
  s.box(f, 0, 2.55, 0, 2.28, 0.6, 2.2, '#3a4c52');
  s.box(f, 0, 3.45, 0.1, 2.7, 0.16, 3.2, CHALK);
  for (let i = 0; i < 4; i++) for (const v of [-1, 1]) s.box(f, v * 1.27, 1.45, 1.9 + i * 0.8, 0.05, 0.4, 0.5, '#3a4c52');
  for (let i = 0; i < 6; i++) for (const v of [-1, 1]) s.ball(f, v * 1.86, 0.75, -3 + i * 1.6, 0.24, '#232a2f', 0.32, 6, 4);
  s.pillar(f, 0, 3.6, 0.8, 0.05, 2.4, '#7a5236', 0.03, 5);
}
function feluccaOfTheTagus(s: Shapes, f: Frame) {
  hull(s, f, 17, 4.2, 1.3, '#6d2f3a', '#a97b52', '#e0b661');
  s.pillar(f, 0, 0.7, -1.2, 0.17, 18, '#8a5c3a', 0.08, 7);
  s.beam(f, [0, 2.1, -1.2], [0.8, 2.5, 7], 0.17, '#d9b27a');
  s.poly(f, '#eadfc3', [[0, 2.3, -0.9], [0.8, 2.7, 6.8], [0.75, 7, 4.6]]);
  s.poly(f, '#f4ead0', [[0, 2.3, -0.9], [0.75, 7, 4.6], [0.45, 12, 1.9], [0, 17.8, -0.9]]);
  s.poly(f, '#e3d3b2', [[0, 1.9, -8.6], [0.6, 2.3, -1.8], [0, 14.5, -1.25]]);
  for (const v of [-1, 1]) s.beam(f, [0, 15.6, -1.2], [v * 1.95, 1.3, 0.4], 0.04, IRON);
  s.beam(f, [0, 16.5, -1.2], [0, 1.9, -8.6], 0.04, IRON);
  s.box(f, 0, 1.1, 4.4, 1.9, 0.9, 2.6, CHALK);
}

/** Three houses faced with patterned blue tiles. */
function tiledHouses(k: Kit) {
  for (const i of [0, 1, 2]) {
    const f = beside(k, -7.4 + i * 7.4, STREET), blue = ['#5f8fae', '#a7c4cc', '#47779c'][i], face = front(f);
    townhouse(k, f, { w: 7.8, h: 11.6 + (i % 2) * 0.9, wall: blue, roof: TILE, shape: 'hip', storeys: 3, columns: 3, balconies: true, panes: { w: 1, h: 2.1 }, door: '#7a3b2e', pitch: 0.3 });
    // A quilt of small white diamonds between the windows.
    for (let row = 0; row < 9; row++) for (let n = 0; n < 9; n++) {
      const u = -3.3 + n * 0.82 + (row % 2) * 0.4, y = 4.3 + row * 0.82;
      if (Math.abs(u) < 3.4) k.poly(face, i === 1 ? '#4c7fa3' : '#e9efe4', [[u - 0.17, y, 0.05], [u, y - 0.17, 0.05], [u + 0.17, y, 0.05], [u, y + 0.17, 0.05]]);
    }
  }
}

function landingStair(k: Kit) {
  const top = beside(k, 0, EDGE), water = onWater(k, 0, EDGE).base.y - top.base.y, rise = 0.32, steps = Math.ceil((0.3 - water) / rise);
  for (const z of [-3.6, 3.6]) {
    k.box(top, 1.4, water - 1, z, 3.4, 1.9 - water, 0.9, LIOZ);
    k.box(top, 1.4, 0.9, z, 3.7, 0.2, 1.1, CHALK);
    k.ball(top, 2.6, 1.5, z, 0.42, LIOZ, 0.42, 8, 5);
  }
  for (let i = 0; i < steps; i++) k.box(top, 0.9 + i * 0.42, water - 1, 0, 0.5, 1.1 - water - i * rise, 6.4, i > steps - 5 ? '#76846a' : LIOZ, i % 2 ? 0.94 : 1.02);
  for (const z of [-6, 6]) bollard(k, top, -0.7, z);
}

/** A corner sentry box with a ribbed dome, standing out on a corbel. */
function sentry(k: Shapes, f: Frame, x: number, y: number, z: number, r = 1.15) {
  k.pillar(f, x, y - 1.7, z, 0.15, 1.7, LIOZ_SHADE, r * 1.05, 8);
  k.pillar(f, x, y, z, r, 2.7, LIOZ, r, 8);
  k.pillar(f, x, y + 2.7, z, r * 1.2, 0.24, CHALK, r * 1.2, 8);
  k.ball(f, x, y + 3, z, r * 1.02, LIOZ, r * 1.25, 8, 6);
  k.pillar(f, x, y + 4.1, z, 0.1, 0.7, CHALK, 0.03, 5);
  for (let i = 0; i < 8; i += 2) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    k.box(f, x + Math.cos(a) * r * 0.94, y + 0.9, z + Math.sin(a) * r * 0.94, 0.34, 1.2, 0.34, '#6d6257');
  }
}
/** Belém Tower: the pointed gun platform reaches towards the rider, with the square keep behind it. */
function belemTower(k: Kit) {
  const f = onWater(k, 0, 37, 0.35), deck = 6.2;
  const platform: Spot[] = [[-12, -8], [12, -8], [12, 9], [6.5, 18], [-6.5, 18], [-12, 9]];
  const grown = (by: number) => platform.map(([x, z]): Spot => [x * by, 3 + (z - 3) * by]);
  prism(k, f, grown(1.1), -4, 5, '#a08f77', 0.96);
  prism(k, f, platform, 1, deck - 1, LIOZ);
  prism(k, f, grown(1.03), 2.4, 0.3, CHALK);
  prism(k, f, grown(1.03), deck - 0.5, 0.4, CHALK);
  merlons(k, f, platform, deck, LIOZ, { w: 1.35, h: 1.5, gap: 0.55, thick: 0.45, pointed: true });
  for (const [i, a] of platform.entries()) {
    const b = platform[(i + 1) % platform.length], g = wallFrame(f, a, b), length = Math.hypot(b[0] - a[0], b[1] - a[1]), guns = Math.round(length / 4.2);
    for (let n = 0; n < guns; n++) {
      const u = ((n + 0.5) * length) / guns;
      k.box(g, u, 3, 0, 1.9, 1.7, 0.3, LIOZ_SHADE);
      arch(k, g, u, 3.1, 0.2, 1.3, 1.4, INK);
      // A round shield with a cross on each merlon group.
      k.box(g, u, deck + 0.35, 0.26, 0.62, 0.7, 0.08, LIOZ_SHADE);
      k.box(g, u, deck + 0.42, 0.31, 0.12, 0.55, 0.06, '#a65b43');
      k.box(g, u, deck + 0.64, 0.31, 0.4, 0.12, 0.06, '#a65b43');
    }
  }
  for (const [x, z] of [platform[2], platform[3], platform[4], platform[5], platform[0]]) sentry(k, f, x, deck + 0.3, z);
  // The keep.
  const keep: Spot[] = [[-6, -13], [6, -13], [6, -1], [-6, -1]], shaft = shift(f, 0, 0, -7);
  k.box(shaft, 0, -4, 0, 13, 5.4, 13, '#a08f77');
  k.box(shaft, 0, 1, 0, 12, 20.6, 12, LIOZ);
  for (const y of [6, 11.2, 16.2, 21]) k.box(shaft, 0, y, 0, 12.5, 0.34, 12.5, CHALK);
  for (const [i, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]].entries()) { k.pillar(shaft, v[0] * 6, 1, v[1] * 6, 0.42, 20.4, i % 2 ? CHALK : LIOZ, 0.42, 6); sentry(k, shaft, v[0] * 5.8, 21.6, v[1] * 5.8, 1); }
  merlons(k, f, keep, 21.6, LIOZ, { w: 1.2, h: 1.4, gap: 0.6, thick: 0.4, pointed: true });
  k.box(shaft, 0, 21.4, 0, 8, 4.6, 8, LIOZ, 0.97);
  k.box(shaft, 0, 25.8, 0, 8.5, 0.3, 8.5, CHALK);
  merlons(k, shaft, [[-4, -4], [4, -4], [4, 4], [-4, 4]], 26.1, LIOZ, { w: 0.9, h: 1, gap: 0.6, thick: 0.35, pointed: true });
  const faces: Frame[] = [end(shaft, 6), front(shaft, -6)];
  for (const g of faces) {
    for (const u of [-3.4, 3.4]) { k.box(g, u, 7.2, 0.05, 1.7, 2.6, 0.2, CHALK); arch(k, g, u, 7.3, 0.2, 1.2, 2.3, INK); }
    for (const u of [-2.6, 0, 2.6]) { k.box(g, u, 17.2, 0.05, 1.6, 2.8, 0.2, CHALK); arch(k, g, u, 17.3, 0.2, 1.05, 2.5, INK); }
    for (const u of [-1.8, 1.8]) arch(k, g, u, 22.6, -1.92, 1.1, 2.2, INK);
  }
  // The arcaded loggia over the platform, and a small balcony towards the shore.
  const loggia = faces[0];
  for (let i = 0; i < 5; i++) k.box(loggia, -3.6 + i * 1.8, 10.5, 0.7, 0.35, 0.9, 1.4, LIOZ_SHADE);
  k.box(loggia, 0, 11.4, 0.95, 9.4, 0.35, 1.9, CHALK);
  k.box(loggia, 0, 11.7, 1.75, 9.2, 0.95, 0.2, LIOZ);
  for (let i = 0; i < 7; i++) { k.box(loggia, -4.4 + i * 1.466, 12.6, 1.7, 0.22, 2, 0.22, CHALK); if (i < 6) arch(k, loggia, -3.66 + i * 1.466, 12.6, 0.12, 1.15, 2.3, INK); }
  k.box(loggia, 0, 14.6, 0.95, 9.6, 0.45, 2, LIOZ);
  k.quad('#c9ad85', loggia(-4.8, 15.05, 2), loggia(4.8, 15.05, 2), loggia(4.8, 16, 0), loggia(-4.8, 16, 0));
  const shoreSide = faces[1];
  k.box(shoreSide, 0, 11.3, 0.6, 3.4, 1.2, 1.2, LIOZ);
  k.box(shoreSide, 0, 14.4, 0.6, 3.6, 0.35, 1.3, CHALK);
  for (const u of [-1.5, 0, 1.5]) k.box(shoreSide, u, 12.5, 1.05, 0.2, 1.9, 0.2, CHALK);
  arch(k, shoreSide, 0, 12.4, 0.08, 2.2, 2, INK);
  // The footbridge from the quay.
  const shore = beside(k, 4, EDGE - 0.5), gate = f(-12, deck - 1.5, 3), length = shore.base.distanceTo(gate);
  shore.base.y += 0.15;
  link(k, shore(0, 0, -0.7), gate, 0.3, '#7a5840');
  link(k, shore(0, 0, 0.7), gate.clone().add(shore(0, 0, 1.4).sub(shore(0, 0, 0))), 0.3, '#7a5840');
  const across = shore(0, 0, 1).sub(shore(0, 0, 0)), planks = Math.round(length / 0.5);
  for (let i = 0; i <= planks; i++) {
    const p = shore(0, 0.18, 0).lerp(gate, i / planks);
    link(k, p.clone().addScaledVector(across, -1.1), p.clone().addScaledVector(across, 1.1), 0.34, i % 2 ? '#a37a56' : '#94694a');
    if (i % 5 === 0) for (const v of [-1.05, 1.05]) { const q = p.clone().addScaledVector(across, v); link(k, q, q.clone().setY(q.y + 1), 0.09, IRON); }
  }
}

function gardenSquare(k: Kit) {
  // A plain square opposite the tower keeps the view open: lawns, clipped hedges and plane trees.
  strip(k, -62, 62, -16.6, -30, '#d8c5a1');
  for (const d of [-44, -15, 15, 44]) {
    strip(k, d - 11, d + 11, -18, -27, '#8ea068', 0.24);
    for (const x of [-17.8, -27.2]) for (let n = -11; n <= 11; n += 2) { const f = beside(k, d + n, x); k.box(f, 0, 0, 0, 0.8, 0.75, 2.05, '#547650', 0.95 + (n % 3) * 0.03); }
    plant(k, d - 5, -22.5, 'oak', 8.5, 0.3);
    plant(k, d + 5, -23, 'oak', 7.5, 0.8);
  }
  for (const d of [-30, 0, 30]) { bench(k, beside(k, d, -19)); lamp(k, beside(k, d + 3, -17.5), { arms: 2 }); }
  for (const d of [-26, 4, 9, 35]) passer(k, beside(k, d, -14.6 - k.random() * 4));
  // A shallow round basin in the middle.
  const f = beside(k, 0, -24);
  k.pillar(f, 0, -0.3, 0, 3, 0.95, LIOZ, 3, 16);
  k.pillar(f, 0, 0.6, 0, 2.6, 0.08, '#6fa3a6', 2.6, 16);
  k.pillar(f, 0, 0.6, 0, 0.35, 1.4, LIOZ, 0.25, 8);
  k.pillar(f, 0, 1.9, 0, 0.3, 0.35, LIOZ, 1.1, 10);
}

function cafe(k: Kit) {
  const f = beside(k, 0, STREET);
  townhouse(k, f, { w: 9, h: 5.2, depth: 6, storeys: 1, columns: 3, wall: '#f3dfb8', roof: TILE, shape: 'hip', chimney: false, door: '#3f6a58' });
  const face = front(f);
  for (const u of [-0.6, 2.2]) { k.box(face, u, 0.4, 0.04, 2.3, 2.9, 0.2, '#3f6a58'); panel(k, face, u, 0.9, 0.16, 1.9, 2.1, '#8fa9a5'); }
  k.moving(placeIn(f, 0, 3.6, 0), (s, o) => {
    for (let i = 0; i < 12; i++) {
      const [a, b] = [-4.2 + i * 0.7, -3.5 + i * 0.7], tint = i % 2 ? CHALK : '#3f7a5e';
      s.poly(o, tint, [[0, 0, a], [0, 0, b], [-1.9, -0.75, b], [-1.9, -0.75, a]]);
      s.poly(o, tint, [[-1.9, -0.75, a], [-1.9, -0.75, b], [-1.9, -1, b - 0.12], [-1.9, -1.08, (a + b) / 2], [-1.9, -1, a + 0.12]], 0.88);
    }
  }, (object, _, gap) => { object.scale.x = 0.55 + 0.45 * cue(gap); });
  for (const z of [-3.4, -1, 1.4, 3.8]) cafeTable(k, f, -2.6 - (z > 0 ? 0.3 : 0), z);
  for (const z of [-5.2, 5.4]) pot(k, f, -1, z, { ball: true, h: 1.6 });
  passer(k, shift(f, -2.6, -0.35, 1.9), 0);
  passer(k, shift(f, -0.8, 0, 0.2), 2);
}

function tramShed(k: Kit) {
  const f = beside(k, 0, STREET), face = front(f), wall = '#e9b679';
  k.box(f, 5, -4, 0, 10, 11, 14, wall);
  k.roof(f, 5.3, 6.6, 0, 9.6, 2.6, 13.6, TILE, wall, 'x');
  // The stepped parapet.
  for (const [w, y, h] of [[14.4, 6.6, 0.9], [9.6, 7.5, 1], [5, 8.5, 1]] as const) { k.box(f, 0.3, y, 0, 0.7, h, w, wall); k.box(f, 0.3, y + h, 0, 0.95, 0.18, w + 0.25, CHALK); }
  k.pillar((x, y, z) => f(-0.12 + y, 8.1 + x, z), 0, 0, 0, 0.62, 0.2, CHALK, 0.62, 12);
  for (const u of [-3.4, 3.4]) {
    arch(k, face, u, 0, 0.05, 5, 5.9, CHALK);
    arch(k, face, u, 0, 0.1, 4.2, 5.4, '#37434a');
    for (let i = -2; i <= 2; i++) k.beam(face, [u, 3.4, 0.16], [u + i * 0.95, 5.15 - Math.abs(i) * 0.42, 0.16], 0.08, CHALK);
    k.box(face, u, 3.3, 0.14, 4.2, 0.14, 0.1, CHALK);
    // The nose of a waiting tram.
    k.box(face, u, 0.8, 0.12, 2.3, 1.1, 0.12, '#edb32f');
    panel(k, face, u, 1.95, 0.2, 2.1, 0.8, '#7d979a');
  }
  for (const u of [-6.9, 0, 6.9]) k.box(face, u, 0, 0.12, 0.55, 6.4, 0.3, CHALK);
  for (const u of [-3.4, 3.4]) for (const r of [-0.72, 0.72]) k.box(f, -2.6, 0.1, u + r, 5.4, 0.07, 0.09, '#6c6a68');
}

function fountain(k: Kit) {
  const f = beside(k, 0, 12.4), face = front(f);
  k.box(f, 0.7, -1, 0, 1.4, 4.4, 4.4, LIOZ);
  k.box(f, 0.7, 3.4, 0, 1.8, 0.3, 4.9, CHALK);
  k.roof(f, 0.7, 3.7, 0, 1.6, 0.9, 4.5, LIOZ_SHADE, LIOZ, 'x');
  for (const u of [-1.9, 1.9]) k.box(face, u, 0, 0.1, 0.45, 3.4, 0.35, CHALK);
  arch(k, face, 0, 0.7, 0.05, 2.8, 2.6, LIOZ_SHADE);
  for (let i = 0; i < 7; i++) { const a = (i * Math.PI) / 6; k.beam(face, [0, 1.9, 0.1], [Math.cos(a) * 1.3, 1.9 + Math.sin(a) * 1.3, 0.14], 0.12, CHALK, 0.24); }
  k.beam(face, [0, 1.6, 0.05], [0, 1.45, 0.55], 0.12, '#c99a3e');
  k.box(face, 0, 0, 0.85, 3.2, 0.75, 1.3, LIOZ);
  k.box(face, 0, 0.62, 0.85, 2.7, 0.16, 0.9, '#6fa3a6');
}
/** Walled terraces with orange trees below the first houses of the old town. */
function terracedGarden(k: Kit) {
  for (const [x, h] of [[-17, 1.3], [-23.5, 2.1]]) wallRun(k, -30, 42, x, h, '#e6d2ae', LIOZ);
  strip(k, -30, 42, -17.4, -23.2, '#8ea068', 0.7);
  strip(k, -30, 42, -24, -31, '#9aa36c', 1);
  for (let d = -26; d < 42; d += 6.5) {
    const tree = beside(k, d, -20.3 - k.random()), high = beside(k, d + 3, -27);
    for (const [f, h] of [[tree, 2.6], [high, 3.4]] as const) {
      k.pillar(f, 0, 0, 0, 0.13, h, '#6b4d3a', 0.1, 6);
      k.ball(f, 0, h + 0.6, 0, 1.35, pick(k, ['#4f7a4b', '#5d8751', '#436c48']), 1.2, 8, 5);
      for (let i = 0; i < 18; i++) k.ball(f, Math.cos(i * 2.4) * 1.2, h - 0.1 + ((i * 5) % 9) * 0.13, Math.sin(i * 2.4) * 1.2, 0.1, '#e08a35', 0.1, 5, 3);
    }
  }
}
/** An old iron refreshment kiosk with a domed roof, and tables around it. */
function kiosk(k: Kit) {
  const f = beside(k, 0, 12.8), green = '#2f5e4e';
  f.base.y += 0.25;
  k.pillar(f, 0, -0.3, 0, 1.75, 0.5, LIOZ, 1.75, 8);
  k.pillar(f, 0, 0.2, 0, 1.45, 1.1, green, 1.45, 8);
  k.pillar(f, 0, 1.3, 0, 1.25, 1.3, '#8aa79c', 1.25, 8);
  k.pillar(f, 0, 1.28, 0, 1.6, 0.1, CHALK, 1.6, 8);
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; k.box(f, Math.cos(a) * 1.36, 0.2, Math.sin(a) * 1.36, 0.14, 2.5, 0.14, green); }
  k.pillar(f, 0, 2.6, 0, 2.5, 0.35, green, 1.5, 8);
  k.pillar(f, 0, 2.52, 0, 2.52, 0.1, CHALK, 2.52, 8);
  k.ball(f, 0, 2.95, 0, 1.45, '#3a705d', 1, 8, 6);
  k.pillar(f, 0, 3.9, 0, 0.12, 0.7, '#d9a441', 0.03, 6);
  for (const [x, z] of [[0.4, 4], [-1.2, 5.6], [0.8, 7.2], [0, -4.2]]) cafeTable(k, f, x, z, CHALK, green);
  for (const z of [4.6, -3.2]) { k.pillar(f, 1.4, 0, z, 0.05, 2.7, '#7a5236', 0.05, 6); k.pillar(f, 1.4, 2.3, z, 1.6, 0.6, '#efe0c0', 0.05, 8); }
  passer(k, shift(f, -2.2, 0, 0.6), 0); passer(k, shift(f, 0.5, 0, 3), 2);
}
/** Painted fishing boats made fast along the quay, with their nets drying above. */
function mooredBoats(k: Kit) {
  for (const [i, d] of [-16, -5, 7, 18].entries()) {
    const tint = ['#b8472f', '#2f6a86', '#e0b04a', '#3f7a5e'][i];
    floating(k, onWater(k, d, 23.5 + (i % 2) * 3, 0.1 * i), (s, f) => {
      hull(s, f, 7.5, 2.3, 0.9, tint, '#a97b52', CHALK);
      s.pillar(f, 0, 0.6, -0.6, 0.07, 6.6, '#7a5236', 0.05, 5);
      s.beam(f, [0, 1.6, -0.6], [0, 5, 2.6], 0.07, '#7a5236');
      for (const z of [-3.4, 3.2]) s.beam(f, [0, 6.6, -0.6], [0, 1, z], 0.025, IRON);
      s.box(f, 0, 0.7, 1.5, 1.2, 0.9, 1.3, CHALK); s.box(f, 0, 1.6, 1.5, 1.4, 0.1, 1.5, tint);
    });
  }
  const f = beside(k, 2, 15);
  for (const z of [-2, 0, 2]) k.pillar(f, 0, -0.2, z, 0.06, 2.6, '#7a5236', 0.05, 5);
  for (let i = 0; i < 9; i++) k.beam(f, [0, 2.2 - 0.2 * Math.abs(Math.sin(i * 0.8)), -2 + i * 0.5], [0.2, 0.5, -2 + i * 0.5], 0.03, '#5f7f86');
  for (const [z, n] of [[4, 2], [5.2, 3]]) for (let i = 0; i < n; i++) crate(k, f, 0, 0.1 + i * 0.4, z, 0.8, 0.38, 1);
}
/** The last houses give way to broad limestone steps up the bank. */
function limestoneSteps(k: Kit) {
  for (let i = 0; i < 7; i++) {
    const x = -17 - i * 1.6;
    for (let d = -26; d < 28; d += 6) { const f = beside(k, d + 3, x); k.box(f, 0.8, -1.5, 0, 1.9, 1.6 + i * 0.32, 6.3, i % 2 ? '#e5d3b0' : '#d9c4a0', 0.97 + ((d + 26) % 4) * 0.02); }
  }
  for (const d of [-20, 0, 20]) { const f = beside(k, d, -16.4); pot(k, f, 0, 0, { ball: true, h: 1.7 }); pot(k, f, 0, 2.4); }
  crate(k, beside(k, 9, -15.4), 0, 0, 0, 0.9, 0.7, 1.2);
}

export const lisbonSights: Sight[] = [
  ...stretches('Lisbon quay and hill', 0, 900, cityStretch),
  { name: 'Yellow tram', at: 45, build: (k) => k.moving(beside(k, 0, TRAM), tram, (object, _, gap) => { object.position.z = 4.5 - 9 * cue(gap); object.position.y = 0.12; }) },
  { name: 'Terraced garden', at: 34, build: terracedGarden },
  { name: 'Lisbon street', at: 140, build: (k) => { terrace(k, -62, 72, STREET, cityHouse(k)); for (const d of [-40, -8, 25, 60]) passer(k, beside(k, d, -14.8)); } },
  { name: 'River launch', at: 145, build: (k) => floating(k, onWater(k, 0, 30, 0.25), launch) },
  { name: 'Blue tiled houses', at: 245, build: tiledHouses },
  { name: 'Upper street', at: 305, build: (k) => { terrace(k, -44, 78, STREET, cityHouse(k)); for (const d of [-30, 12, 40]) passer(k, beside(k, d, -14.8)); } },
  { name: 'Fishing boats', at: 215, build: mooredBoats },
  { name: 'Iron kiosk', at: 186, build: kiosk },
  { name: 'More fishing boats', at: 612, build: mooredBoats },
  { name: 'River kiosk', at: 628, build: kiosk },
  { name: 'Ferry launch', at: 760, build: (k) => floating(k, onWater(k, 0, 31, 0.3), launch) },
  { name: 'Landing stair', at: 345, build: landingStair },
  { name: 'Belém Tower', at: 550, build: belemTower },
  { name: 'Garden square', at: 456, build: gardenSquare },
  { name: 'Café', at: 565, build: cafe },
  { name: 'Lower street', at: 540, build: (k) => terrace(k, -18, 14, STREET, cityHouse(k)) },
  { name: 'Baker street', at: 670, build: (k) => { terrace(k, -98, 104, STREET, cityHouse(k)); for (const d of [-70, -20, 22, 60]) passer(k, beside(k, d, -14.8)); } },
  { name: 'Flax sail', at: 675, build: (k) => floating(k, onWater(k, 0, 40, 0.5), feluccaOfTheTagus) },
  { name: 'Tram shed', at: 785, build: tramShed },
  { name: 'Last street', at: 820, build: (k) => terrace(k, -26, 18, STREET, cityHouse(k)) },
  { name: 'Drinking fountain', at: 865, build: fountain },
  { name: 'Limestone steps', at: 872, build: limestoneSteps },
];
