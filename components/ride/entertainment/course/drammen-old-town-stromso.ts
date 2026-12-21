import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, bays, dentils, drum, flying, hipped, opening, place, pole, prism, row, span, walls, type Opening, type Spot } from './drammen-old-town-parts';

const CREAM = '#e6cf9f', TRIM = '#d2b88b', ROSE = '#c98a86', ROOF = '#3b3e45', PLUM = '#5b4234';
const pairs: Opening = { w: 1, h: 2.5, arch: 'round', trim: TRIM, edge: 0.2, bars: PLUM, grid: [0, 1], sill: TRIM };
const plain: Opening = { w: 1.2, h: 1.9, trim: '#efdcb4', edge: 0.16, bars: PLUM, grid: [1, 1], sill: TRIM };

/** The hotel of the 1870s: paired arches, a cut corner and a curved gable towards the square. */
function corner(k: Shapes, f: Frame) {
  const plan: Spot[] = [[-34.2, 1], [-33.5, 13.3], [-30.6, 15.65], [-19, 15.65], [-19, 1]];
  prism(k, f, plan, -3, 14, CREAM, ROOF);
  const sides = [span(f, plan[0], plan[1]), span(f, plan[1], plan[2]), span(f, plan[2], plan[3])];
  for (const [i, { f: g, width }] of sides.entries()) {
    const xs = i === 1 ? [0] : [-width / 3.1, 0, width / 3.1];
    for (const [y, h, out] of [[0, 0.8, 0.12], [4.5, 0.4, 0.3], [8.5, 0.3, 0.22], [11.9, 0.3, 0.2], [13.4, 0.6, 0.7]] as const) k.box(g, 0, y, out / 2, width, h, out + 0.1, TRIM);
    k.box(g, 0, 4.9, 0.03, width - 0.6, 0.55, 0.12, ROSE);
    k.box(g, 0, 8.8, 0.03, width - 0.6, 0.45, 0.12, ROSE);
    dentils(k, g, width, 12.7, TRIM, 0.85, 0.5);
    for (const x of xs) {
      opening(k, g, x, 0.9, { w: i === 1 ? 1.5 : 2.3, h: 3.2, arch: 'round', trim: TRIM, edge: 0.35, fill: '#4b4a49', bars: PLUM, grid: [1, 0] });
      for (const y of [5.6, 9.3]) row(k, g, i === 1 ? [0] : [x - 0.62, x + 0.62], y, pairs);
      opening(k, g, x, 12.25, { w: 0.45, h: 0.45, fill: '#4a4036' });
    }
    const piers = i === 1 ? [-width / 2 + 0.3, width / 2 - 0.3] : [-1.5, -0.5, 0.5, 1.5].map((n) => n * (width / 3.05));
    for (const x of piers) k.box(g, x, 4.9, 0.08, 0.38, 7, 0.24, TRIM);
    for (const x of bays(Math.round(width), width)) k.box(g, x, 14, -0.1, 0.24, 0.8, 0.24, TRIM);
    k.box(g, 0, 14.8, -0.1, width, 0.2, 0.4, TRIM);
  }
  const g = sides[0].f;
  k.box(g, 0, 14, -0.5, 4.8, 2.2, 1.2, CREAM);
  k.box(g, 0, 16.2, -0.5, 5.2, 0.3, 1.4, TRIM);
  for (const z of [-1, 0.05]) k.poly(g, CREAM, Array.from({ length: 9 }, (_, i) => [Math.cos((i * Math.PI) / 8) * 1.7, 16.5 + Math.sin((i * Math.PI) / 8) * 1.5, z] as const));
  opening(k, g, 0, 14.3, { ...pairs, w: 1.1, h: 1.7, out: 0.1 });
  for (const s of [-1, 1]) k.box(g, s * 2.1, 14, -0.4, 0.8, 3, 1.4, TRIM);
  // A low roof behind the balustrade, ending in a bare firewall towards the bank.
  hipped(k, f, -26, 14, 8.2, 12.6, 13.2, 3.4, ROOF, 0);
  k.box(f, -26, 0, 1.05, 13.6, 14.6, 0.3, ROSE);
  pole(k, g, 0, 17.6, -0.5, 6);
}

/** The long yellow wing beside the ride and the pink-ended wing behind it. */
function wings(k: Shapes, f: Frame) {
  k.box(f, 0.2, -3, 9, 38.4, 16.4, 12.9, '#e2c58c');
  hipped(k, f, 0.2, 13.4, 9, 38.4, 12.9, 4.4, ROOF, 0.6);
  const back: Spot[] = [[7, 2.6], [7, -27.8], [14.7, -30.9], [18.6, -29.7], [19.4, -26], [19.4, 2.6]];
  prism(k, f, back, -3, 13.4, '#e2c58c');
  hipped(k, f, 13.2, 13.4, -13.5, 12.4, 33, 4.2, ROOF, 0.4);
  for (const side of [span(f, [-19, 15.45], [19.4, 15.45]), span(f, [19.4, 15.5], [19.4, 2.6])]) {
    const xs = bays(Math.round(side.width / 2.9), side.width - 1);
    for (const [y, h] of [[0, 0.8], [4.3, 0.35], [12.9, 0.6]] as const) k.box(side.f, 0, y, 0.1, side.width, h, 0.4, TRIM);
    row(k, side.f, xs, 1, { ...plain, w: 1.6, h: 2.8, arch: 'round' });
    for (const y of [5.2, 8, 10.7]) row(k, side.f, xs, y, plain);
  }
  for (const { f: g, width } of [span(f, back[1], [7, 2.5]), span(f, [6.9, 2.55], [-19, 2.55])]) {
    for (const y of [1.2, 4.9, 8, 10.9]) row(k, g, bays(Math.round(width / 3.6), width), y, plain);
  }
  for (const { f: g, width } of [span(f, back[2], back[1]), span(f, back[3], back[2]), span(f, back[4], back[3]), span(f, [19.4, 2.6], [19.4, -8]), span(f, [19.4, -8], back[4])]) {
    const xs = bays(Math.max(1, Math.round(width / 3.6)), width - 0.4);
    k.box(g, 0, 0.8, 0.02, width, 12.4, 0.12, '#d9848a');
    for (const y of [4, 7.2, 10.3, 13]) k.box(g, 0, y, 0.06, width, 0.4, 0.2, '#e8d3a8');
    for (let i = 0; i <= xs.length; i++) k.box(g, -width / 2 + (i * width) / xs.length, 0, 0.06, 0.45, 13.4, 0.2, '#e8d3a8');
    for (const y of [1.2, 4.9, 8, 10.9]) row(k, g, xs, y, plain);
  }
}

const HOTEL = [-87.6, 122.4] as const, hotelFrame = (f: Frame) => place(f, 0, 0, 0.527, -0.85);
export const centralHotel: Landmark = {
  name: 'Hjørnegården på Strømsø torg',
  at: HOTEL,
  base: 2.8,
  replaces: [991464924],
  reach: 38,
  build(k, ground) {
    corner(k, hotelFrame(ground));
    wings(k, hotelFrame(ground));
  },
  moving: [flying((f) => place(hotelFrame(f), -33.4, 7.2)(0, 23.5, 0))],
};

const ORANGE = '#d4593a', SAND = '#ddd2bb', STONE = '#8f8c80';
/** The former bank by the square: orange-red plaster between pale pilasters. */
export const bank: Landmark = {
  name: 'Den gamle banken på Strømsø torg',
  at: [-76.5, 147.6],
  base: 2.5,
  replaces: [111633152],
  reach: 21,
  build(k, ground) {
    const f = place(ground, 0, 0, 0.866, 0.499), main = place(f, 0.4, 4.3), w = 26.4, d = 15, high = 8.6;
    k.box(main, 0, -3, 0, w, high + 3, d, ORANGE);
    k.box(main, 0, -3, 0, w + 0.3, 4.9, d + 0.3, STONE);
    k.box(main, 0, 1.9, 0, w + 0.4, 0.3, d + 0.4, SAND);
    hipped(k, main, 0, high, 0, w, d, 5.4, ROOF, 0.9);
    for (const [i, side] of around(main, w, d).entries()) {
      const n = i % 2 ? 3 : 5, inner = side.width - 5;
      k.box(side.f, 0, high - 1.2, 0.08, side.width, 1.2, 0.35, SAND);
      dentils(k, place(side.f, 0, 0.2), side.width, high - 0.55, SAND, 0.75, 0.35);
      for (const s of [-1, 1]) k.box(side.f, s * (side.width / 2 - 1), 1.9, 0.1, 2, high - 2.4, 0.35, SAND);
      for (let j = 1; j < n; j++) k.box(side.f, -inner / 2 + (j * inner) / n, 1.9, 0.08, 0.75, high - 2.4, 0.3, SAND);
      const xs = bays(n, inner);
      row(k, side.f, xs, 3.9, { w: 1.35, h: 2.7, trim: SAND, edge: 0.26, bars: '#d9d3c4', grid: [2, 2], sill: SAND });
      row(k, side.f, i === 0 ? xs.filter((_, j) => j !== 2) : xs, 0.3, { w: 1.2, h: 1, fill: '#4b4f50', out: 0.15 });
      if (i === 0) {
        k.box(side.f, 0, 0, 0.3, 2.3, 3.7, 0.6, SAND);
        opening(k, side.f, 0, 0.2, { w: 1.4, h: 2.8, fill: '#b98a3f', bars: '#8b6428', grid: [1, 2], out: 0.55 });
      }
    }
    for (const x of [-7, 0, 7]) k.box(main, x, 12.4, 0, x ? 1 : 2.2, 2.6, 1, '#4f3d39');
    k.box(f, -0.7, -3, -9.8, 12.7, 8, 13, SAND);
    hipped(k, f, -0.7, 5, -9.8, 12.7, 13, 1.4, ROOF, 0.4);
  },
};

/** The round shopping hall with its yellow glass, seen across the old roundabout. */
export const globus: Landmark = {
  name: 'Globusgården',
  at: [-94, 210.6],
  base: 2.7,
  replaces: [13306928],
  reach: 27,
  build(k, f) {
    const n = 40, step = (2 * Math.PI) / n, yellow = '#d8b429', pane = '#6d7560', dark = '#33352f';
    drum(k, f, 0, -3, 0, 21.6, 6.4, '#4b5557', 21.6, n);
    drum(k, f, 0, 3.3, 0, 24.6, 0.45, '#d6d2c2', 24.6, n);
    drum(k, f, 0, 3.75, 0, 24.2, 4, dark, 24.2, n);
    drum(k, f, 0, 7.7, 0, 24.6, 0.4, dark, 24.6, n);
    drum(k, f, 0, 8, 0, 13, 2.6, '#8b8f8c', 12.4, 20);
    for (let i = 0; i < n; i++) {
      const a = i * step, side = place(f, Math.sin(a) * 24.14, Math.cos(a) * 24.14, Math.sin(a), Math.cos(a)), low = place(f, Math.sin(a) * 21.55, Math.cos(a) * 21.55, Math.sin(a), Math.cos(a));
      for (const s of [-1, 1]) {
        k.quad(yellow, side(s * 0.94 - 0.84, 5.75, 0.1), side(s * 0.94 + 0.84, 5.75, 0.1), side(s * 0.94 + 0.84, 7.5, 0.1), side(s * 0.94 - 0.84, 7.5, 0.1));
        k.quad((i + (s > 0 ? 1 : 0)) % 3 ? yellow : pane, side(s * 0.94 - 0.84, 3.95, 0.1), side(s * 0.94 + 0.84, 3.95, 0.1), side(s * 0.94 + 0.84, 5.55, 0.1), side(s * 0.94 - 0.84, 5.55, 0.1));
      }
      if (i % 4) opening(k, low, 0, 0.4, { w: 2.9, h: 2.6, fill: '#90a3a5', trim: '#3a3f40', edge: 0.12 });
      else k.pillar(f, Math.sin(a) * 23.6, 0, Math.cos(a) * 23.6, 0.22, 3.4, '#c9c5b6', 0.22, 8);
    }
  },
};

const YELLOWISH = '#dccb95', BOARDS = '#cdbb85', WHITE = '#f6f3ea', TILES = '#3e3f47';
const pane2: Opening = { w: 1.15, h: 1.85, trim: WHITE, edge: 0.14, fill: '#5d6d76', bars: WHITE, grid: [1, 1], sill: BOARDS };

function manorFront(k: Shapes, f: Frame) {
  for (const x of [-7.3, -4.9, 4.7, 7.1]) for (const y of [0.9, 4.2]) opening(k, f, x, y, pane2);
  for (const s of [-1, 1]) {
    opening(k, f, s * 2.15, 1.1, { ...pane2, w: 1, h: 1.6, grid: [3, 3] });
    opening(k, f, s * 2.15, 4, { w: 1.7, h: 2.5, arch: 'round', trim: '#bfae79', edge: 0.12, fill: YELLOWISH });
    for (const x of [3.4, 6, 8.95]) k.box(f, s * x, 3.7, 0.06, 0.3, 3, 0.16, '#c4b27c');
  }
  opening(k, f, 0, 0.2, { w: 1.35, h: 2.6, trim: WHITE, edge: 0.14, fill: '#f0ede2', bars: '#b9b6a8', grid: [1, 2] });
  opening(k, f, 0, 3.8, { ...pane2, w: 1.3, h: 2.8, arch: 'round', grid: [2, 2] });
  k.box(f, 0, 3.45, 0.6, 2.4, 0.16, 1.2, '#33363a');
  for (let i = 0; i <= 8; i++) k.box(f, -1.15 + i * 0.29, 3.6, 1.15, 0.05, 0.85, 0.05, '#33363a');
  for (const s of [-1, 1]) k.box(f, s * 1.15, 4.4, 0.6, 0.06, 0.06, 1.15, '#33363a');
  k.box(f, 0, 4.4, 1.15, 2.4, 0.07, 0.07, '#33363a');
}

export const gulskogen: Landmark = {
  name: 'Gulskogen gård',
  at: [-2050.4, -700.4],
  base: 7.6,
  replaces: [436840365, 436840364],
  reach: 13,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.545, 0.838), w = 18.4, d = 9.4, high = 7;
    k.box(f, 0, -3, 0, w + 0.15, 3.35, d + 0.15, '#8e8a80');
    k.box(f, 0, -3, 0, w, high + 3, d, YELLOWISH);
    for (const [y, h, out] of [[3.25, 0.28, 0.2], [6.7, 0.35, 0.4]] as const) k.box(f, 0, y, 0, w + out, h, d + out, BOARDS);
    const sides = around(f, w, d);
    for (const { f: g, width } of sides) for (let y = 0.6; y < 3.1; y += 0.42) k.box(g, 0, y, 0.02, width, 0.05, 0.08, BOARDS);
    hipped(k, f, 0, high, 0, w, d, 4.4, TILES, 0.75);
    manorFront(k, sides[0].f);
    manorFront(k, sides[2].f);
    for (const { f: g } of [sides[1], sides[3]]) {
      for (const y of [0.9, 4.2]) row(k, g, [-3, 0, 3], y, pane2);
      k.box(g, 0, 7.2, -1.4, 1.9, 2.3, 2.6, YELLOWISH);
      k.roof(g, 0, 9.5, -1.6, 2.1, 1.1, 3.2, TILES, YELLOWISH, 'z');
      opening(k, g, 0, 7.6, { ...pane2, w: 0.95, h: 1.7, arch: 'round', out: -0.1 });
    }
    for (const x of [-2.6, 2.6]) k.box(f, x, 10.4, 0, 0.95, 2.4, 0.95, '#8b8a83');
  },
};

/** The white manor beside the stadium, with its low courtyard houses. */
export const marienlyst: Landmark = {
  name: 'Marienlyst gård',
  at: [-238.7, 304.7],
  base: 3,
  replaces: [139881652, 442039923, 442039924],
  reach: 65,
  build(k, ground) {
    const houses = [[0, 0, 16, 9.6, 6.3, 3.7], [30.7, 28.3, 8.6, 8.4, 3.9, 3.2], [45.1, 39.7, 9.8, 7.2, 3, 1.4]] as const;
    for (const [i, [x, z, w, d, high, h]] of houses.entries()) {
      const f = place(ground, x, z, -0.987, 0.164);
      k.box(f, 0, -3, 0, w + 0.1, 3.5, d + 0.1, '#8f8c86');
      k.box(f, 0, -3, 0, w, high + 3, d, WHITE);
      hipped(k, f, 0, high, 0, w, d, h, i ? '#8a5644' : TILES, 0.6);
      for (const [side, { f: g, width }] of around(f, w, d).entries()) {
        const n = Math.round(width / 0.8), xs = bays(Math.max(2, Math.round(width / 3.2)), width);
        for (let j = 0; j <= n; j++) k.box(g, -width / 2 + (j * width) / n, 0.5, 0.02, 0.1, high - 0.6, 0.08, '#e0ddd2');
        row(k, g, side === 0 && !i ? xs.filter((x) => Math.abs(x) > 1) : xs, 1.2, { ...pane2, w: 1, h: 1.5, fill: '#44525a' });
        if (!i) row(k, g, xs, 4, { ...pane2, w: 1, h: 1.5, fill: '#44525a' });
      }
      if (i) continue;
      opening(k, place(f, 0, d / 2), 0, 0.3, { w: 1.7, h: 2.6, trim: '#e5e2d6', edge: 0.25, fill: '#6d7f77', bars: '#51605a', grid: [1, 2], out: 0.2 });
      for (const s of [-3.4, 3.4]) k.box(f, s, high + 2.2, 0, 0.9, 2.4, 0.9, '#8b8a83');
    }
  },
};
