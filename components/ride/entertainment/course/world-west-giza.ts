import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import { boulder } from './flora';
import { bench, beside, CHALK, crate, end, front, INK, IRON, palm, panel, passer, pick, placeIn, pot, prism, rail, shift, stretches, tyre, wallRun, windows, type Place, type Spot } from './world-west-parts';

const LIME = ['#e6bd85', '#d9ac73', '#cf9f68', '#e0b57c'], MUD = '#dcb488', PLASTER = '#f0dbb6';

/** Squared stone lying about, singly and in broken rows. */
function blocks(k: Kit, along: number, x: number, count: number) {
  for (let i = 0; i < count; i++) {
    const f = beside(k, along + (k.random() - 0.5) * 9, x + (k.random() - 0.5) * 6, k.random() * 1.4), h = 0.5 + k.random() * 0.8;
    k.box(f, 0, -0.5, 0, 0.8 + k.random() * 1.3, h + 0.5, 1 + k.random() * 1.6, pick(k, LIME), 0.94 + k.random() * 0.1);
  }
}
/** A broken shelf of rock with a lit top and a shaded lip. */
function ledge(k: Kit, from: number, to: number, x: number, h: number) {
  let last: ReturnType<typeof beside> | null = null, reach = 0;
  for (let d = from; d <= to; d += 3) {
    const f = beside(k, d, x + Math.sin(d * 0.21 + x) * 1.6), taper = Math.min(1, (d - from) / 6, (to - d) / 6), next = h * taper * (0.8 + 0.3 * k.random());
    if (last) {
      const [a, b] = [last(0, reach, 0), f(0, next, 0)], tint = pick(k, ['#c08f5c', '#b58353', '#c99a66']);
      k.quad(tint, last(-0.4, -0.5, 0), f(-0.4, -0.5, 0), b, a, 0.82);
      k.quad('#e3bd88', a, b, f(5, next * 0.95, 0), last(5, reach * 0.95, 0));
      k.quad(tint, last(5, reach * 0.95, 0), f(5, next * 0.95, 0), f(8, -0.6, 0), last(8, -0.6, 0));
      if (next > 0.5) k.quad('#a87848', last(-0.25, reach * 0.45, 0), f(-0.25, next * 0.45, 0), f(-0.18, next * 0.62, 0), last(-0.18, reach * 0.62, 0));
    }
    last = f;
    reach = next;
  }
}
function plateau(k: Kit, from: number, to: number) {
  for (const side of [-1, 1]) {
    for (let d = from + 8; d < to; d += 16 + k.random() * 10) {
      const x = side * (9.5 + k.random() * 13);
      if (k.random() < 0.5) blocks(k, d, x, 3);
      else for (let i = 0; i < 4; i++) boulder((tint, shade, ...points) => k.face({ '#71626a': '#b5824f', '#79696c': '#c49460' }[tint] ?? '#e2ba83', shade, ...points), beside(k, d + k.random() * 5, x + k.random() * 4).base, 0.25 + k.random() * 0.6);
    }
    for (let d = from + k.random() * 20; d < to - 10; d += 34) ledge(k, d, d + 18 + k.random() * 12, side * (26 + k.random() * 18), 0.9 + k.random() * 1.4);
    for (let d = from; d < to - 14; d += 40) ledge(k, d + k.random() * 12, d + 30 + k.random() * 12, side * (52 + k.random() * 24), 1.8 + k.random() * 2);
    // Gravel and pebbles by the road, then dry tufts.
    for (let i = 0; i < 40; i++) {
      const f = beside(k, from + k.random() * (to - from), side * (4.4 + k.random() ** 2 * 12)), r = 0.1 + k.random() * 0.22;
      k.ball(f, 0, 0, 0, r, pick(k, LIME), r * 0.8, 5, 3);
    }
    for (let i = 0; i < 48; i++) {
      const f = beside(k, from + k.random() * (to - from), side * (5.5 + k.random() * 18));
      for (let n = 0; n < 5; n++) { const a = n * 1.26 + i; k.poly(f, n % 2 ? '#a9905a' : '#8f7f50', [[-0.05, -0.05, 0], [0.05, -0.05, 0], [Math.cos(a) * 0.3, 0.32 + (n % 3) * 0.08, Math.sin(a) * 0.3]]); }
    }
  }
}

function pyramid(k: Shapes, f: Frame, size: number, h: number, o: { courses: number; foot: string; casing?: number; base?: number }) {
  const { courses, foot, casing = 0, base = 14 } = o;
  k.box(f, 0, -base, 0, size + 4, base + 0.4, size + 4, '#bf9058');
  const step = h / courses;
  for (let i = 0; i < courses; i++) {
    const t = i / courses, w = size * (1 - t), y = i * step + 0.4;
    if (t > 1 - casing) {
      // Smooth casing survives around the tip, with a ragged lower edge.
      k.pillar(shift(f, 0, 0, 0, Math.PI / 4), 0, y - step * 0.3, 0, (w * 1.05) / Math.SQRT2, h - y + 0.4, '#f4e2bd', 0.05, 4);
      break;
    }
    const tint = t < 0.07 ? foot : LIME[(i * 7) % 4], shade = 0.93 + ((i * 13) % 5) * 0.03, [a, b] = [w / 2, (w - (size / courses) * 0.55) / 2];
    // Each course leans back slightly, which reads as weathered steps.
    prism(k, f, [[-a, -a], [a, -a], [a, a], [-a, a]], y, step, tint, b / a);
    if (w > 6) for (const [n, g] of [end(f, a), front(f, -a)].entries()) for (let j = 0; j < 5; j++) {
      const u = (((i * 31 + j * 17 + n * 11) % 20) / 20 - 0.48) * w * 0.94;
      panel(k, g, u, y + step * 0.08, 0.06, 1 + ((i + j) % 3) * 0.6, step * 0.8, j % 2 ? '#c4935a' : '#eccb96', shade);
    }
  }
}
/** Beside the road, but facing the same way as `other`. */
function aligned(k: Kit, other: Place, along: number, x: number) {
  return beside(k, along, x, (other.yaw - beside(k, along, x).yaw) * Math.sign(x));
}
function gizaGroup(k: Kit) {
  // All three share one orientation, and stand far enough apart to show three separate summits.
  const great = beside(k, 0, -66, 0.5);
  great.base.y -= 0.3;
  const face = end(great, 33);
  pyramid(k, great, 66, 42, { courses: 44, foot: '#b98a55' });
  // The old entrance: a dark cut under two leaning slabs.
  k.box(face, 0, 5.6, -5, 5, 4.4, 3, '#b98a55');
  panel(k, face, 0, 5.8, -3.4, 1.7, 2.2, INK);
  for (const v of [-1, 1]) k.beam(face, [v * 2.1, 7.7, -3.3], [0, 9.7, -3.3], 0.8, '#ecd0a0');
  pyramid(k, aligned(k, great, 88, -118), 61, 40, { courses: 38, foot: '#b98a55', casing: 0.24, base: 24 });
  pyramid(k, aligned(k, great, 168, -92), 34, 21, { courses: 24, foot: '#96674f', base: 20 });
  // Two small queens' pyramids, worn down, beside the big one.
  for (const i of [0, 1]) pyramid(k, aligned(k, great, -46 + i * 2, -34 - i * 17), 11, 6.4 - i, { courses: 10, foot: '#b98a55', base: 5 });
  // A walled causeway leads the eye from the road to the foot of the stones.
  for (let i = 0; i < 9; i++) for (const v of [-1, 1]) { const f = beside(k, -14 + v * 2.4 + i * 0.9, -13 - i * 2.2); k.box(f, 0, -0.6, 0, 2.4, 1.2 + ((i * 5) % 3) * 0.2, 0.8, LIME[i % 4]); }
}
/** The floor and stumps of a pillared temple hall. */
function templeRuins(k: Kit) {
  const f = beside(k, 0, 24, 0.15), stone = '#d3a873';
  k.box(f, 0, -2, 0, 15, 2.4, 26, '#c4935f');
  k.box(f, 0, 0.4, 0, 14.4, 0.12, 25.4, '#ecd0a0');
  for (let i = 0; i < 6; i++) for (const x of [-4.4, 0, 4.4]) {
    const h = [5.2, 5.2, 2.1, 5.2, 1.2, 3.4][(i * 2 + Math.round(x / 4.4) + 1) % 6], z = -10.5 + i * 4.2;
    k.box(f, x, 0.5, z, 1.25, h, 1.25, LIME[(i + 1) % 4]);
    if (h > 5 && i < 5 && [5.2, 5.2, 2.1, 5.2, 1.2, 3.4][((i + 1) * 2 + Math.round(x / 4.4) + 1) % 6] > 5) k.box(f, x, 5.7, z + 2.1, 1.35, 0.9, 5.5, stone);
    else if (h > 5) k.box(f, x, 5.7, z, 1.5, 0.45, 1.5, stone);
  }
  for (let i = 0; i < 9; i++) k.box(f, 7, 0.4, -12 + i * 3, 1.3, 1.2 + ((i * 7) % 5) * 0.75, 2.9, LIME[i % 4]);
  for (const [d, x, h] of [[24, 27, 8], [28, 31, 6.6], [21, 33, 7.2]]) palm(k, beside(k, d, x), h);
  blocks(k, -17, 17, 6);
  passer(k, beside(k, -2, 14.5)); passer(k, beside(k, -0.6, 14));
}
function mastaba(k: Kit) {
  const f = beside(k, 0, -30, 0.25), plan: Spot[] = [[-6, -10], [6, -10], [6, 10], [-6, 10]];
  for (let i = 0; i < 8; i++) prism(k, f, plan.map(([x, z]): Spot => [x * (1 - i * 0.022), z * (1 - i * 0.014)]), -0.6 + i * 0.8, 0.8, LIME[(i * 3) % 4], 0.985);
  const face = front(f, -6);
  for (const u of [-5, 4]) { k.box(face, u, 0, -0.35, 2.7, 3.4, 0.7, '#e9c691'); panel(k, face, u, 0, 0.03, 1.5, 2.7, '#5d4238'); k.box(face, u, 2.7, 0.03, 2.3, 0.4, 0.3, PLASTER); }
  for (let i = 0; i < 5; i++) k.box(face, -8 + i * 4, 4.4, -0.35, 0.8, 0.45, 0.5, '#8c6345');
  blocks(k, 14, -24, 7);
}
function flatHouse(k: Kit, f: Frame, o: { w: number; h: number; depth?: number; wall: string; door: string; stairs?: boolean }) {
  const { w, h, depth = 8, wall, door, stairs } = o, face = front(f);
  k.box(f, depth / 2, -3, 0, depth, 3 + h, w, wall);
  for (const v of [-1, 1]) { k.box(f, depth / 2, h, v * (w / 2 - 0.15), depth, 0.75, 0.3, wall, 1.04); k.box(f, depth / 2 + v * (depth / 2 - 0.15), h, 0, 0.3, 0.75, w, wall, 0.98); }
  k.box(f, depth / 2, -0.3, 0, depth + 0.12, 0.8, w + 0.12, '#b98a5c');
  k.box(face, -w * 0.24, 0, 0.04, 1.7, 2.7, 0.24, PLASTER);
  panel(k, face, -w * 0.24, 0, 0.18, 1.15, 2.35, door);
  windows(k, face, { columns: 2, rows: h > 5 ? 2 : 1, span: w * 0.6, y: 1.2, storey: 2.8, w: 0.8, h: 1.1, frame: PLASTER, glass: '#5b6a68', bars: false });
  windows(k, end(shift(f, depth / 2, 0, 0), w / 2), { columns: 2, rows: h > 5 ? 2 : 1, span: depth * 0.8, y: 1.2, storey: 2.8, w: 0.75, h: 1.1, frame: PLASTER, glass: '#5b6a68', bars: false });
  for (let i = 0; i < 5; i++) k.beam(face, [-w * 0.4 + i * w * 0.2, h - 0.5, 0], [-w * 0.4 + i * w * 0.2, h - 0.5, 0.45], 0.16, '#7a5638');
  if (stairs) for (let i = 0; i < 9; i++) k.box(f, 0.8 + i * 0.6, -0.5, w / 2 + 0.55, 0.62, 0.8 + i * (h / 9.5), 1, wall, 0.94 + (i % 2) * 0.05);
}
function edgeOfTown(k: Kit) {
  const f = beside(k, 0, -14);
  flatHouse(k, f, { w: 10, h: 5.6, wall: PLASTER, door: '#2f6480' });
  k.pillar(f, 5.6, 5.6, 2.6, 0.9, 1.7, '#8fa0a0', 0.9, 10);
  k.pillar(f, 5.6, 7.3, 2.6, 0.9, 0.3, '#a9b5b0', 0.2, 10);
  k.box(f, 5.5, 5.6, -2.4, 3.4, 2.2, 3.6, MUD);
  flatHouse(k, beside(k, 13, -15), { w: 8, h: 4, wall: '#e6c294', door: '#6f4631', stairs: false });
  flatHouse(k, beside(k, -15, -17), { w: 9, h: 6.6, wall: '#eccda0', door: '#3f7a6c', stairs: true });
  flatHouse(k, beside(k, 3, -31), { w: 12, h: 7.4, wall: MUD, door: '#6f4631' });
  flatHouse(k, beside(k, 21, -30), { w: 9, h: 5, wall: PLASTER, door: '#2f6480' });
  for (const [d, x, h] of [[-26, -12, 7.5], [-22.5, -14, 6.2], [8, -11.5, 7], [22, -12.5, 8]]) palm(k, beside(k, d, x), h, { lean: 0.5 });
  bench(k, beside(k, -4.5, -12.6));
  passer(k, beside(k, -6.5, -11.5));
  pot(k, f, -0.7, 3.8);
}
function busStop(k: Kit) {
  const f = beside(k, 0, 12.5);
  for (const z of [-3.2, 0, 3.2]) k.pillar(f, 2.6, -0.3, z, 0.08, 3, '#7c868a', 0.08, 6);
  for (const z of [-3.2, 3.2]) k.pillar(f, -0.2, -0.3, z, 0.07, 3.4, '#7c868a', 0.07, 6);
  for (let i = 0; i < 4; i++) { const [a, b] = [-3.6 + i * 1.8, -1.8 + i * 1.8], mid = (a + b) / 2; k.poly(f, '#d9b27c', [[-0.6, 3.1, a], [-0.6, 3.4, mid], [3, 3, mid], [3, 2.7, a]], 1.05); k.poly(f, '#c99c66', [[-0.6, 3.4, mid], [-0.6, 3.1, b], [3, 2.7, b], [3, 3, mid]]); }
  k.box(f, 2.1, 0.4, 0, 0.6, 0.1, 5.4, '#8a5f3f');
  for (const z of [-2.2, 2.2]) k.box(f, 2.1, -0.2, z, 0.4, 0.65, 0.1, IRON);
  for (const z of [-1.4, 1]) passer(k, shift(f, 0.7, 0, z));
  // The minibus waits on its own lay-by.
  const bus = beside(k, -9, 13.2);
  k.box(bus, 0, 0.45, 0, 2.1, 1, 5.6, '#f1e0bd');
  k.box(bus, 0, 1.45, 0.15, 1.95, 0.8, 5.1, '#2f3c42');
  k.box(bus, 0, 2.25, 0.15, 2.05, 0.18, 5.3, '#f7ead0');
  k.box(bus, 0, 0.95, 0, 2.16, 0.16, 5.64, '#bb5b3d');
  for (const z of [-1.7, -0.5, 0.8, 2]) k.box(bus, 0, 1.45, z, 2, 0.8, 0.12, '#f1e0bd');
  for (const x of [-0.95, 0.95]) for (const z of [-1.8, 1.8]) tyre(k, bus, x, 0.42, z, 0.42);
  for (const u of [-0.75, 0.75]) k.box(bus, u, 0.7, 2.82, 0.3, 0.2, 0.05, '#c64d32');
  for (const z of [-1.4, 0.4]) crate(k, bus, 0, 2.45, z, 1.3, 0.4, 1.1, '#9d7650');
}
function surveyCamp(k: Kit) {
  const f = beside(k, 0, 18, 0.2), canvas = '#f3e2bf';
  const peaks: [number, number, number][] = [[0, 4.2, -3], [0, 4.2, 3]];
  for (const p of peaks) k.pillar(f, p[0], -0.4, p[2], 0.09, 4.7, '#8a6040', 0.07, 6);
  for (const [x, z] of [[-3.4, -5], [-3.4, 5], [3.4, -5], [3.4, 5]]) { k.pillar(f, x, -0.4, z, 0.07, 2.9, '#8a6040', 0.06, 6); k.beam(f, [x, 2.4, z], [x * 1.55, -0.1, z * 1.28], 0.04, CHALK); }
  k.poly(f, canvas, [[0, 4.2, -3], [0, 4.2, 3], [3.4, 2.5, 5], [3.4, 2.5, -5]], 0.94);
  k.poly(f, '#e6cfa2', [[0, 4.2, 3], [-3.4, 2.5, 5], [3.4, 2.5, 5]]);
  k.poly(f, '#d9bf90', [[0, 4.2, -3], [-3.4, 2.5, -5], [3.4, 2.5, -5]]);
  k.moving(placeIn(f, 0, 4.2, 0), (s, o) => s.poly(o, canvas, [[0, 0, -3], [0, 0, 3], [-3.4, -1.7, 5], [-3.4, -1.7, -5]], 1.04), (object, seconds) => { object.rotation.z = 0.05 + 0.05 * Math.sin(seconds * 1.7); });
  k.box(f, 1, 0.75, 0, 1.2, 0.08, 3.4, '#a5784f');
  for (const x of [0.6, 1.4]) for (const z of [-1.4, 1.4]) k.box(f, x, -0.2, z, 0.08, 1, 0.08, '#7a5638');
  k.box(f, 1, 0.84, -0.3, 0.8, 0.02, 1.2, CHALK);
  for (const [z, n] of [[-3.4, 3], [-2.2, 2], [3.4, 2]]) for (let i = 0; i < n; i++) crate(k, f, 1.8, i * 0.55, z, 0.9, 0.5, 1.1, i % 2 ? '#94694a' : '#a98055');
  for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3; k.beam(f, [-5 + Math.cos(a) * 0.7, -0.1, 6 + Math.sin(a) * 0.7], [-5, 1.4, 6], 0.07, '#d9a441'); }
  k.box(f, -5, 1.4, 6, 0.32, 0.4, 0.5, '#3a5560');
  passer(k, shift(f, -4.3, 0, 6.6), 0.8);
  passer(k, shift(f, 0, 0, 0.5), 2.6);
}
function restStop(k: Kit) {
  const f = beside(k, 0, 14);
  for (const x of [0, 4.4]) for (const z of [-3.6, 0, 3.6]) k.pillar(f, x, -0.4, z, 0.13, 3.2, '#8a6040', 0.11, 6);
  for (let i = 0; i < 15; i++) k.box(f, 2.2, 2.9, -4.2 + i * 0.6, 5.6, 0.12, 0.42, i % 2 ? '#c4a366' : '#d6b87c');
  k.box(f, 4.6, 0, 0, 0.3, 2.6, 7.6, PLASTER);
  k.box(f, 3.8, 0, 0, 0.9, 0.5, 6.4, '#ecd5a8');
  for (const [x, z] of [[0.6, 4.8], [1.5, 5.2], [0.9, 5.9]]) { k.pillar(f, x, -0.2, z, 0.38, 1.15, '#356f8c', 0.38, 9); for (const y of [0.15, 0.6]) k.pillar(f, x, y, z, 0.41, 0.07, '#2b5a73', 0.41, 9); }
  passer(k, shift(f, 1.6, 0, -1.6), 1.2);
  palm(k, beside(k, 8, 20), 7.5); palm(k, beside(k, -8, 21), 6.4, { lean: -0.5 });
}
function quarryWall(k: Kit) {
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - row; i++) {
    if ((i * 5 + row * 3) % 11 === 0 && row > 1) continue;
    const f = beside(k, -8 + row * 0.9 + i * 1.75, -17 - row * 0.35), h = 0.95;
    k.box(f, 1, -0.6 + row * h, 0, 3.4 - row * 0.4, h - 0.07, 1.66, LIME[(i + row * 3) % 4], 0.92 + ((i * 7 + row) % 4) * 0.04);
  }
  blocks(k, 11, -15, 8);
  k.beam(beside(k, 8, -14.4), [0, 0, 0], [2.4, 3.6, 0], 0.13, '#8a6040');
}
function courtyards(k: Kit) {
  const f = beside(k, 5.5, 17), g = beside(k, -5.5, 18);
  flatHouse(k, f, { w: 8.5, h: 4.4, wall: MUD, door: '#6f4631', stairs: true });
  flatHouse(k, g, { w: 8.5, h: 6.4, wall: PLASTER, door: '#2f6480' });
  flatHouse(k, beside(k, -17, 20), { w: 9, h: 4.6, wall: '#e6c294', door: '#3f7a6c' });
  flatHouse(k, beside(k, 22, 24), { w: 10, h: 6.8, wall: '#eccda0', door: '#6f4631' });
  wallRun(k, 12, 40, 14, 1.7, '#e1bb8a', '#cda271');
  wallRun(k, -44, -22, 14, 1.7, '#e1bb8a', '#cda271');
  for (const x of [1.5, 6.5]) k.pillar(f, x, 4.4, 0, 0.06, 2.4, '#7a5638', 0.05, 5);
  k.beam(f, [1.5, 6.6, 0], [6.5, 6.6, 0], 0.04, IRON);
  k.moving(placeIn(f, 0, 6.55, 0), (s, o) => {
    for (const [i, tint] of ['#efe0c0', '#3f6f86', '#c97450', '#e8c787', '#efe0c0'].entries()) for (let n = 0; n < 4; n++) s.poly(o, n % 2 ? CHALK : tint, [[1.8 + i * 0.95, -n * 0.32, 0], [2.6 + i * 0.95, -n * 0.32, 0], [2.6 + i * 0.95, -(n + 1) * 0.32, 0.03], [1.8 + i * 0.95, -(n + 1) * 0.32, 0.03]]);
  }, (object, seconds) => { object.rotation.x = 0.09 * Math.sin(seconds * 1.9); });
  for (const [d, x, h] of [[14, 12.5, 7], [-12.5, 13.5, 8], [30, 20, 7.4], [-28, 19, 6.6]]) palm(k, beside(k, d, x), h);
  passer(k, beside(k, -1, 13.5));
}
function produceStand(k: Kit) {
  const f = beside(k, 0, -13);
  for (const x of [0, 2.4]) for (const z of [-2.8, 2.8]) k.pillar(f, x, -0.3, z, 0.07, x ? 3 : 2.6, '#8a6040', 0.06, 5);
  for (let i = 0; i < 8; i++) k.poly(f, i % 2 ? '#e9d9b5' : '#33507e', [[2.8, 2.8, -3 + i * 0.75], [2.8, 2.8, -2.25 + i * 0.75], [-0.8, 2.2, -2.25 + i * 0.75], [-0.8, 2.2, -3 + i * 0.75]]);
  for (let i = 0; i < 6; i++) {
    crate(k, f, 0.1, 0.35, -2.4 + i * 0.96, 1, 0.42, 0.85);
    const fruit = ['#8fae45', '#e0953a', '#d9b43c', '#7f9f44', '#c8553a', '#e0953a'][i];
    for (let n = 0; n < 9; n++) k.ball(f, -0.22 + (n % 3) * 0.3, 0.86 + (n === 4 ? 0.14 : 0), -2.66 + i * 0.96 + Math.floor(n / 3) * 0.27, 0.16, fruit, 0.16, 5, 3);
  }
  k.box(f, 0.1, -0.3, 0, 0.9, 0.65, 5.4, '#7a5638');
  passer(k, shift(f, 1.5, 0, -0.6), 0);
  passer(k, shift(f, -1.4, 0, 1.4), 3);
  flatHouse(k, beside(k, -13, -15), { w: 10, h: 4.8, wall: PLASTER, door: '#2f6480' });
  flatHouse(k, beside(k, 12, -17), { w: 9, h: 6.2, wall: MUD, door: '#6f4631', stairs: true });
  for (const [d, x, h] of [[5.5, -13, 7], [-22, -13, 7.6], [22, -14, 6.5]]) palm(k, beside(k, d, x), h);
}
/** Riding camels resting beside the track, saddled with folded blankets. */
function camels(k: Kit) {
  for (const [i, [d, x]] of ([[0, 15], [5, 17.5], [-5, 18]] as const).entries()) {
    const f = beside(k, d, x, 0.6 + i * 0.5), coat = ['#c99a63', '#b98753', '#d9b07a'][i];
    k.ball(f, 0, 0.75, 0, 0.75, coat, 0.6, 8, 5);
    k.ball(f, 0, 0.7, 0.9, 0.62, coat, 0.52, 8, 5);
    k.ball(f, 0, 0.72, -0.8, 0.6, coat, 0.52, 8, 5);
    k.ball(f, 0, 1.25, 0.05, 0.45, coat, 0.6, 7, 4);
    for (const u of [-0.5, 0.5]) for (const z of [-0.8, 0.9]) k.beam(f, [u, 0.35, z], [u, 0.05, z - 0.8], 0.24, coat, 0.17);
    k.beam(f, [0, 0.75, -1.2], [0, 0.95, -1.75], 0.42, coat, 0.32);
    k.beam(f, [0, 0.95, -1.72], [0, 2.05, -1.95], 0.32, coat, 0.24);
    k.beam(f, [0, 2.05, -1.8], [0, 1.93, -2.45], 0.32, coat, 0.2);
    k.box(f, 0, 1.15, 0.05, 1.25, 0.12, 0.95, ['#a8452f', '#33507e', '#d9a441'][i]);
    for (const u of [-0.64, 0.64]) k.box(f, u, 0.65, 0.05, 0.05, 0.55, 0.95, ['#a8452f', '#33507e', '#d9a441'][i], 0.9);
  }
  passer(k, beside(k, 1.8, 13.6));
}
/** Date palms round a small well house, where the ground holds some water. */
function palmGrove(k: Kit, along: number, x: number) {
  for (let i = 0; i < 11; i++) palm(k, beside(k, along + (k.random() - 0.5) * 30, x + (k.random() - 0.5) * 14), 6 + k.random() * 4, { date: i % 3 === 0, lean: (k.random() - 0.4) * 1.4 });
  for (let i = 0; i < 16; i++) k.ball(beside(k, along + (k.random() - 0.5) * 30, x + (k.random() - 0.5) * 14), 0, 0.1, 0, 0.6 + k.random() * 0.6, pick(k, ['#7f8a50', '#8f9458', '#6d7f4c']), 0.5, 7, 4);
  flatHouse(k, beside(k, along + 4, x), { w: 6, h: 3.4, depth: 5, wall: PLASTER, door: '#3f7a6c' });
}

export const gizaSights: Sight[] = [
  ...stretches('Rocky plateau', 900, 1800, plateau),
  { name: 'Edge of town', at: 960, build: edgeOfTown },
  { name: 'Bus shelter', at: 1060, build: busStop },
  { name: 'Palm grove', at: 1100, build: (k) => { palmGrove(k, 0, -30); palmGrove(k, 14, 38); } },
  { name: 'Well and palms', at: 1550, build: (k) => { palmGrove(k, 0, 27); palmGrove(k, 60, -36); } },
  { name: 'Mastaba', at: 1160, build: mastaba },
  { name: 'Camel stand', at: 1212, build: camels },
  { name: 'Survey camp', at: 1260, build: surveyCamp },
  { name: 'Pyramids of Giza', at: 1402, build: gizaGroup },
  { name: 'Temple ruins', at: 1325, build: templeRuins },
  { name: 'Rest stop', at: 1470, build: restStop },
  { name: 'Cut stone', at: 1570, build: quarryWall },
  { name: 'Courtyard homes', at: 1680, build: courtyards },
  { name: 'Roadside wall', at: 1730, build: (k) => { wallRun(k, -48, 24, -15, 1.6, '#e1bb8a', '#cda271'); rail(k, -48, 24, -14.6, 0.1, 0.3, '#c4935a'); } },
  { name: 'Produce stand', at: 1770, build: produceStand },
];
