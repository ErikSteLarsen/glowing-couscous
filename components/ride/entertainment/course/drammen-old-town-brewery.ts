import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, band, bays, hipped, opening, place, prism, row, taper, type Opening, type Spot } from './drammen-old-town-parts';

const GREY = '#8a8e90', DEEP = '#74797c', WHITE = '#ece9e0', WINE = '#8e3a3c', PANE = '#4a5660';
const small: Opening = { w: 1.5, h: 2.1, trim: WHITE, edge: 0.3, fill: '#4b3f45', bars: WINE, grid: [1, 1] };

/** From the river, x follows the quay and 0 is where the ornate front meets the long white one. */
const quay = (f: Frame, at: readonly [number, number]) => place(f, 390 - at[0], -7 - at[1], -0.4965, 0.868);

function curve(k: Shapes, f: Frame, x: number, y: number, r: number) {
  const arc = (q: number, z: number) => Array.from({ length: 11 }, (_, i) => [x + Math.cos((i * Math.PI) / 10) * q, y + Math.sin((i * Math.PI) / 10) * q * 0.72, z] as const);
  k.box(f, x, y - 2.4, 0.2, r * 2, 2.4, 0.7, WHITE);
  k.box(f, x, y - 2.4, 0.4, r * 2 - 0.9, 2.45, 0.5, DEEP);
  for (const z of [-0.15, 0.55]) k.poly(f, WHITE, arc(r, z));
  k.poly(f, DEEP, arc(r - 0.5, 0.65));
}
function pointed(k: Shapes, f: Frame, x: number, y: number, w: number, h: number) {
  const a = w / 2;
  k.box(f, x, y - 0.8, 0.2, w, 0.8, 0.7, WHITE);
  for (const z of [-0.15, 0.55]) k.poly(f, DEEP, [[x - a, y, z], [x + a, y, z], [x, y + h, z]]);
  for (const s of [-1, 1]) k.beam(f, [x + s * (a + 0.2), y - 0.1, 0.5], [x, y + h + 0.1, 0.5], 0.8, WHITE);
  k.box(f, x, y + h - 0.2, 0.4, 1.4, 1, 1.1, WHITE);
}

function ornate(k: Shapes, f: Frame) {
  const w = 44.4, high = 18.4, n = 9, step = w / n, bay = (i: number) => -w + (i + 0.5) * step;
  k.box(f, -w / 2, -3, -13, w, high + 3, 26, GREY);
  k.box(f, -w / 2, high, -13, w + 0.3, 0.3, 26.3, WHITE);
  for (let i = 0; i <= n; i++) k.box(f, -w + i * step, -3, 0.15, i % n ? 0.6 : 1.1, high + 3, 0.5, WHITE);
  for (const [y, h] of [[-3, 3.8], [5.6, 0.7], [11, 0.7], [15.4, 0.35], [17.4, 1]] as const) k.box(f, -w / 2, y, 0.12, w, h, 0.4, WHITE);
  for (let i = 0; i < n; i++) {
    const x = bay(i);
    opening(k, f, x, 12.3, small);
    k.poly(f, WHITE, [[x - 0.9, 16.4, 0.1], [x, 16.1, 0.1], [x + 0.9, 16.4, 0.1], [x, 16.7, 0.1]]);
    if (i < 7) {
      k.box(f, x, 6.8, 0, 2, 3.2, 0.16, '#a9aca9');
      if (i % 2) opening(k, f, x, 0.8, { w: 1.7, h: 3.7, arch: 'round', trim: WHITE, edge: 0.25, fill: '#a9aca9' });
    } else {
      opening(k, f, x, 1, { w: 1.7, h: 3.7, arch: 'round', trim: WHITE, edge: 0.3, fill: WINE, bars: '#c98f8b', grid: [1, 2] });
      const round = Array.from({ length: 12 }, (_, j) => [Math.cos((j * Math.PI) / 6), Math.sin((j * Math.PI) / 6)] as const);
      for (const [r, z, tint] of [[1.05, 0.1, WHITE], [0.75, 0.16, WINE]] as const) k.poly(f, tint, round.map(([a, b]) => [x + a * r, 8.4 + b * r, z] as const));
    }
  }
  curve(k, f, bay(1), 20.2, 2.5);
  curve(k, f, bay(4), 20.2, 2.5);
  pointed(k, f, (bay(7) + bay(8)) / 2, 18.9, 9.6, 4);
  pointed(k, place(f, -w, -13, -1, 0), 0, 18.9, 20, 4);
  for (const [x, z] of [[-34, -14], [-18, -17]] as const) k.box(f, x, high, z, 6, 2, 4, '#b8bcbc');
}

function longWhite(k: Shapes, f: Frame) {
  const w = 65.6, high = 17.4, n = 18, step = w / n;
  k.box(f, w / 2, -3, -13, w, high + 3, 25.6, '#c9ccca');
  k.box(f, w * 0.41, high, -13, w * 0.8, 1.6, 25.6, '#d4d6d3');
  for (let i = 0; i <= n; i++) k.box(f, i * step, -3, 0.2, 0.55, 3 + (i > n * 0.8 ? 15.6 : high), 0.5, WHITE);
  for (const [y, h, tint] of [[1.1, 4.1, '#7f8688'], [6, 3.5, '#8d9396'], [10.4, 3.7, '#7b8387']] as const) k.box(f, w / 2, y, 0, w, h, 0.16, tint);
  for (const y of [0.2, 5.2, 9.6, 14.2]) k.box(f, w / 2, y, 0.1, w, 0.75, 0.4, WHITE);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * step;
    if (i % 5 !== 4) row(k, f, [x - 0.75, x + 0.75], 6.7, { w: 1.2, h: 2.2, trim: WHITE, edge: 0.1, fill: PANE, bars: WHITE, grid: [0, 1] });
    if (i > 8) opening(k, f, x, 11.3, { w: 2.4, h: 2.2, trim: WHITE, edge: 0.1, fill: PANE, bars: WHITE, grid: [1, 0] });
  }
  k.box(f, 42, high + 1.6, -13, 22, 2.6, 12, '#bfc3c2');
  for (const x of [44, 49]) {
    k.pillar(f, x, high + 4.2, -11, 0.9, 1.6, '#7d8385', 0.9, 10);
    k.pillar(f, x, high + 5.8, -11, 1.1, 0.7, '#5f6567', 0.8, 10);
  }
  for (const x of [0.6, 1.7]) k.pillar(f, x, 0, 0.9, 0.42, 21.4, '#aeb5b8', 0.42, 8);
}

function maltTower(k: Shapes, f: Frame) {
  const t = place(f, 83, -13.6), w = 12.2, d = 23, eaves = 16;
  k.box(f, 71.5, -3, -13, 12, 13, 25, '#b9bcb9');
  k.box(t, 0, -3, 0, w, eaves + 3, d, GREY);
  hipped(k, t, 0, eaves, 0, w, d, 5.8, '#46494e', 0.7);
  for (const [i, side] of around(t, w, d).entries()) {
    for (const s of [-1, 1]) k.box(side.f, s * (side.width / 2 - 0.35), -3, 0.05, 0.7, eaves + 3, 0.25, WHITE);
    for (const y of [5.2, 15.2]) k.box(side.f, 0, y, 0.05, side.width, 0.8, 0.25, WHITE);
    const xs = i % 2 ? bays(5, side.width - 2) : [-3.3, 0, 3.3];
    for (const y of [6.9, 11]) row(k, side.f, xs, y, small);
    row(k, side.f, xs, 0.8, { ...small, w: 1.8, h: 3.4, arch: 'round' });
  }
  const front = place(t, 0, d / 2);
  k.box(front, 0, 15.4, -0.8, 3.4, 3.2, 2.2, WHITE);
  taper(k, front, 0, 18.6, -0.8, 3.6, 2.4, 0.9, 1.6, 2.4, WHITE);
  opening(k, front, 0, 16, { ...small, w: 1.2, h: 1.9, out: 0.3 });
  for (const x of [89.8, 91]) k.pillar(f, x, 6, -20, 0.4, 19, '#b9bfc1', 0.4, 8);
}

function lowHall(k: Shapes, f: Frame) {
  const plan: Spot[] = [[89, -1.9], [153.3, -9.4], [137.6, -61.4], [115.5, -54.8], [109.7, -74], [95.2, -72.8], [72.6, -76], [68.3, -27]];
  prism(k, f, plan, -3, 8.6, '#b7bab8', '#8b9091');
  band(k, f, plan, 8.2, 0.7, WHITE, 0.2);
  const g = place(f, 121.2, -5.65, 0.1158, 1), w = 64.6, n = 12, step = w / n;
  for (let i = 0; i <= n; i++) k.box(g, -w / 2 + i * step, 0, 0.1, 0.6, 8.6, 0.4, WHITE);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * step;
    k.box(g, x, 1.2, 0, step - 0.8, 5.8, 0.16, GREY);
    opening(k, g, x, 1.4, { ...small, w: 2, h: 4.4, arch: 'round', edge: 0.3, fill: i % 3 ? '#a9aca9' : WINE });
  }
  for (const i of [2.5, 8.5]) curve(k, g, -w / 2 + i * step, 9.4, 2.4);
}

/** The river end of the block furthest east: four floors of dark ribbon windows. */
function eastBlock(k: Shapes, f: Frame) {
  const plan: Spot[] = [[137.6, -61.4], [153.3, -9.4], [175.8, -17.3], [154.8, -87.8], [109.7, -74.2], [115.5, -54.8]];
  prism(k, f, plan, -3, 17.4, '#a7acae', '#8b9091');
  band(k, f, plan, 17, 0.7, WHITE, 0.2);
  for (const y of [1.4, 5.4, 9.4, 13.2]) band(k, f, plan, y, 2, '#4c5c68', 0.07);
  plan.forEach(([x, z], i) => {
    const [p, q] = plan[(i + 1) % plan.length], n = Math.round(Math.hypot(p - x, q - z) / 4.5);
    for (let j = 0; j <= n; j++) k.box(f, x + ((p - x) * j) / n, 0, z + ((q - z) * j) / n, 0.5, 17.2, 0.5, WHITE);
  });
}

const WEST = [415, 0] as const, EAST = [507, 12] as const;
export const breweryWest: Landmark = {
  name: 'Bryggeriet ved elva',
  at: WEST,
  base: 2,
  replaces: [991419546, 991419678],
  reach: 78,
  build(k, ground) {
    const f = quay(ground, WEST);
    ornate(k, f);
    longWhite(k, f);
  },
};
export const breweryEast: Landmark = {
  name: 'Bryggeriet, tårnet og hallen',
  at: EAST,
  base: 2.3,
  replaces: [991420206, 991419722, 991418887, 111637612],
  reach: 80,
  build(k, ground) {
    const f = quay(ground, EAST);
    maltTower(k, f);
    lowHall(k, f);
    eastBlock(k, f);
  },
};
