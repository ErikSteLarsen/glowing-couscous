import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, battlement, bays, band, dentils, drum, flying, hipped, letters, opening, place, pole, prism, row, taper, type Opening, type Spot, GLASS } from './drammen-old-town-parts';

const BRICK = '#ad6250', MILK = '#f1e8d5', GRANITE = '#b9a596', SASH = '#54392c', ROOF = '#4b5257', GREEN = '#3d8a4c';

/** The square's own directions: x along Engene and Hauges gate, z down towards the river. */
export function squareFrame(f: Frame, at: readonly [number, number]): Frame {
  return place(f, -at[0], -at[1], -0.455, 0.89);
}

const upper: Opening = { w: 1.5, h: 3.5, arch: 'round', trim: MILK, edge: 0.42, fill: GLASS, bars: SASH, grid: [1, 2], sill: MILK };
const lower: Opening = { w: 1.35, h: 2.7, trim: MILK, edge: 0.4, fill: GLASS, bars: SASH, grid: [1, 1], sill: MILK };

function base(k: Shapes, f: Frame, w: number) {
  k.box(f, 0, -3, 0.12, w, 3.7, 0.5, GRANITE);
  k.box(f, 0, 0.7, 0.06, w, 1, 0.35, MILK);
  k.box(f, 0, 5.7, 0.08, w, 0.35, 0.4, MILK);
}

function plainBay(k: Shapes, f: Frame, w: number, count: number, door = false) {
  const xs = bays(count, w);
  base(k, f, w);
  row(k, f, door ? xs.slice(0, -1) : xs, 1.9, lower);
  if (door) {
    opening(k, f, xs[count - 1], 0.3, { w: 2.1, h: 4.2, arch: 'round', trim: MILK, edge: 0.4, fill: '#6a4128', bars: SASH, grid: [1, 2], out: 0.3 });
    letters(k, f, 'RÅDHUS', xs[count - 1], 5.05, 0.18, 0.42, MILK);
  }
  row(k, f, xs, 6.35, upper);
  battlement(k, f, w, 10.9, 2.3, MILK);
}

/** The raised middle of each front: three arches, three tall windows, a white panel and slim turrets. */
function middleBay(k: Shapes, f: Frame, w: number, doors: boolean) {
  const xs = bays(3, w - 1.6);
  base(k, f, w);
  k.box(f, 0, 0.7, 0.1, w, 5, 0.3, MILK, 0.97);
  for (const x of xs) {
    opening(k, f, x, doors ? 0.2 : 1.6, { w: 1.9, h: doors ? 4.6 : 3.3, arch: 'round', trim: '#dfd2ba', edge: 0.35, fill: doors ? SASH : GLASS, bars: '#3b2a22', grid: [1, 1], out: 0.2 });
    opening(k, f, x, 6.35, upper);
  }
  k.box(f, 0, 10.75, 0.1, w - 3, 1.1, 0.26, MILK);
  if (!doors) letters(k, f, 'RET OG SANDHED', 0, 11.05, 0.27, 0.5, '#8d7f68');
  battlement(k, f, w - 1.4, 12.2, 2.4, MILK);
  for (const s of [-1, 1]) {
    k.box(f, (s * (w - 0.9)) / 2, 0, 0.12, 1, 12.2, 0.7, MILK, 0.98);
    drum(k, f, (s * (w - 0.9)) / 2, 12.2, 0, 0.6, 3.3, MILK);
    drum(k, f, (s * (w - 0.9)) / 2, 15.2, 0, 0.6, 0.45, MILK, 0.85);
    drum(k, f, (s * (w - 0.9)) / 2, 15.65, 0, 0.85, 0.5, MILK);
  }
}

/** An eight-sided castle tower with a white crown and small tower heads on it. */
function castleTower(k: Shapes, f: Frame, r: number, high: number, heads: number, crown = 2.6) {
  drum(k, f, 0, -3, 0, r, high - crown + 3, BRICK);
  drum(k, f, 0, high - crown, 0, r, crown * 0.36, MILK, r + 0.42);
  drum(k, f, 0, high - crown * 0.64, 0, r + 0.42, crown * 0.4, MILK);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4, side = place(f, Math.sin(a) * (r + 0.42) * 0.924, Math.cos(a) * (r + 0.42) * 0.924, Math.sin(a), Math.cos(a));
    const w = (r + 0.42) * 0.765;
    for (const x of [-0.25, 0.25]) k.box(side, x * w * 1.1, high - crown * 0.24, -0.15, w * 0.3, crown * 0.24, 0.3, MILK);
    for (const x of [-0.33, 0, 0.33]) k.box(side, x * w, high - crown * 0.98, -0.2, w * 0.17, crown * 0.3, 0.36, '#d9ccb4');
    if (i % 2 < heads) {
      const b = a + Math.PI / 8, d = r + 0.36;
      drum(k, f, Math.sin(b) * d, high - crown * 0.7, Math.cos(b) * d, 0.26, crown * 0.8, MILK);
      drum(k, f, Math.sin(b) * d, high + crown * 0.1, Math.cos(b) * d, 0.36, 0.22, MILK, 0.05);
    }
  }
}

/** The frame of one side of an eight-sided tower. */
const facet = (f: Frame, r: number, i: number) => {
  const a = (i * Math.PI) / 4;
  return place(f, Math.sin(a) * r * 0.924, Math.cos(a) * r * 0.924, Math.sin(a), Math.cos(a));
};

const RAADHUS = [192.2, -389.1] as const;
/** The corner tower stands 1.7 m further from the street than in the city, clear of the rider. */
const RAADHUS_PLAN = [RAADHUS[0] - 1.7, RAADHUS[1]] as const;
export const raadhus: Landmark = {
  name: 'Drammen rådhus',
  at: RAADHUS,
  base: 6,
  replaces: [151921527],
  reach: 36,
  build(k, ground) {
    const f = squareFrame(ground, RAADHUS_PLAN);
    prism(k, f, [[-20.1, -419], [15.3, -419], [15.3, -426.9], [11.1, -435.2], [-6.5, -435.2], [-6.7, -454.8], [-20.1, -454.6]], -3, 12, BRICK, ROOF);
    hipped(k, f, -2.4, 12, -427, 33, 14, 1.6, ROOF, -0.6);
    hipped(k, f, -13.3, 12, -444, 11.5, 20, 1.6, ROOF, -0.6);
    k.box(f, -1.2, -3, -418.6, 11, 15.4, 2.3, BRICK);
    k.box(f, -20.6, -3, -438, 2.1, 15.4, 9.9, BRICK);
    const south = (x: number, z = -419) => place(f, x, z), west = (z: number, x = -20.1) => place(f, x, z, -1, 0);
    plainBay(k, south(-11.8), 10.3, 3);
    middleBay(k, south(-1.2, -417.45), 11, false);
    plainBay(k, south(9.8), 11, 3, true);
    plainBay(k, west(-428), 9.9, 3);
    middleBay(k, west(-438, -21.65), 9.9, true);
    plainBay(k, west(-448.8), 11.6, 3);
    for (const [x, z] of [[14.9, -418.9], [-20, -454.2]] as const) {
      k.box(f, x, -3, z, 1.1, 14.6, 1.1, MILK);
      drum(k, f, x, 11.6, z, 0.65, 3, MILK);
      drum(k, f, x, 14.6, z, 0.65, 0.9, MILK, 0.95);
    }
    for (const x of [-12, 4]) k.box(f, x, 12.5, -428, 1.2, 2.4, 0.9, BRICK);
    const t = place(f, -19.3, -420);
    k.box(t, 0, -3, 0, 5.4, 8.7, 5.4, BRICK);
    k.box(t, 0, -3, 0, 5.9, 3.7, 5.9, GRANITE);
    k.box(t, 0, 0.7, 0, 5.7, 1, 5.7, MILK);
    k.box(t, 0, 5.6, 0, 5.8, 0.4, 5.8, MILK);
    for (const [i, side] of around(t, 5.4, 5.4).entries()) {
      k.poly(side.f, MILK, [[-2.8, 6, 0.1], [2.8, 6, 0.1], [0.5, 7.4, -0.5], [-0.5, 7.4, -0.5]]);
      if (i === 0) opening(k, side.f, 0, 0.3, { w: 1.7, h: 4.1, trim: MILK, edge: 0.6, fill: SASH, bars: '#2f211a', grid: [1, 3], out: 0.3 });
      if (i === 3) opening(k, side.f, 0, 1.9, lower);
    }
    taper(k, t, 0, 6, 0, 5.4, 5.4, 1.2, 4.4, 4.4, MILK);
    castleTower(k, t, 2.6, 21.9, 0);
    drum(k, t, 0, 15.5, 0, 2.78, 0.35, MILK);
    for (let i = 0; i < 8; i++) {
      const side = facet(t, 2.6, i);
      opening(k, side, 0, 16, { w: 0.85, h: 2.3, arch: 'round', trim: MILK, edge: 0.24, bars: SASH });
      if (i % 2) for (const x of [-0.35, 0.35]) opening(k, side, x, 13, { w: 0.4, h: 1.1, arch: 'round', trim: '#a04d3a', edge: 0.1, fill: '#33302f' });
      else opening(k, side, 0, 7.6, { w: 1, h: 3.4, arch: 'round', trim: '#a04d3a', edge: 0.2, bars: SASH, grid: [0, 1] });
    }
    pole(k, t, 0, 21, 0, 6.5);
  },
  moving: [flying((f) => squareFrame(f, RAADHUS_PLAN)(-19.3, 27.5, -420))],
};

const ANNEX = [225, -380] as const;
/** The brown brick office block of the 1980s that rises behind the town hall. */
export const raadhusAnnex: Landmark = {
  name: 'Rådhuset, nybygget',
  at: ANNEX,
  base: 6.2,
  replaces: [335586193],
  reach: 34,
  build(k, ground) {
    const f = squareFrame(ground, ANNEX), brown = '#8d5a48', dark = '#5f4138', pane = '#48565e';
    const blocks: ReadonlyArray<readonly [Spot[], number]> = [
      [[[15.6, -417.4], [44.9, -416.9], [44, -431], [11.2, -431]], 23.2],
      [[[10.6, -431], [19, -431], [19, -463.8], [10.6, -463.9]], 20],
      [[[19, -431], [44, -431], [42, -463.2], [19, -463.8]], 13.4],
    ];
    for (const [points, high] of blocks) {
      prism(k, f, points, -3, high, brown, '#6d6a66');
      band(k, f, points, high - 0.5, 0.7, dark, 0.1);
      const floors = Math.floor((high - 4.4) / 3.1);
      for (let i = 0; i < floors; i++) band(k, f, points, 4.6 + i * 3.1, 1.35, pane, 0.08);
      points.forEach(([x, z], i) => {
        const [p, q] = points[(i + 1) % points.length], n = Math.round(Math.hypot(p - x, q - z) / 2.6);
        for (let j = 0; j <= n; j++) k.box(f, x + ((p - x) * j) / n, 4.4, z + ((q - z) * j) / n, 0.62, high - 5, 0.62, brown);
      });
    }
    k.box(f, 30, 23.2, -424, 14, 2.2, 7, dark);
  },
};

const BRANNVAKT = [142.5, -408.3] as const;
export const brannvakt: Landmark = {
  name: 'Gamle brannvakten',
  at: BRANNVAKT,
  base: 5.3,
  replaces: [151921863],
  reach: 19,
  build(k, ground) {
    const f = squareFrame(ground, BRANNVAKT);
    k.box(f, -57.2, -3, -427.9, 19, 11.4, 13.2, BRICK);
    k.box(f, -57.2, -3, -427.9, 19.4, 4, 13.6, MILK);
    k.box(f, -57.2, 4.7, -427.9, 19.3, 0.3, 13.5, MILK);
    k.box(f, -57.2, 7.9, -427.9, 19.3, 0.55, 13.5, MILK);
    k.box(f, -70, -3, -429.3, 7, 9, 8, BRICK);
    hipped(k, f, -70, 6, -429.3, 7, 8, 1.8, ROOF);
    hipped(k, f, -57.2, 8.5, -427.9, 19, 13.2, 3.7, ROOF, 0.45);
    k.box(f, -61, 10, -430, 1, 3, 1, BRICK);
    const south = place(f, 0, -421.3), east = place(f, -47.7, -429, 1, 0), green: Opening = { w: 1.15, h: 2.3, trim: MILK, edge: 0.1, bars: GREEN, grid: [1, 2] };
    dentils(k, place(f, -58, -421.2), 15, 7.6, MILK, 0.5, 0.26);
    dentils(k, place(east, 0, 0), 10, 7.6, MILK, 0.5, 0.26);
    row(k, south, [-63.8, -61, -58.1, -55.1, -52.6], 5.1, green);
    for (const x of [-62.1, -57.7]) {
      opening(k, south, x, 0.05, { w: 3.5, h: 3.9, arch: 'round', trim: MILK, edge: 0.3, fill: GREEN, out: 0.2 });
      for (const [a, w] of [[-0.86, 1.4], [0.86, 1.4]] as const) for (const y of [1.2]) k.box(south, x + a, y, 0.38, w, 0.85, 0.08, GLASS);
      for (const a of [-1, -0.5, 0, 0.5, 1]) k.beam(south, [x, 2.15, 0.4], [x + Math.sin(a) * 1.6, 2.15 + Math.cos(a) * 1.6, 0.4], 0.1, MILK);
    }
    row(k, south, [-54.6, -53.2], 1.1, { ...green, w: 0.8, h: 2, arch: 'round', out: 0.16 });
    row(k, east, bays(4, 9.6), 5.1, green);
    row(k, east, [-3.6, -1, 0.4, 1.8, 4], 1.1, { ...green, w: 0.9, h: 2.2, arch: 'round', out: 0.2 });
    for (const [x, z] of [[-67.3, -421.2], [-48.6, -435.6]] as const) {
      const t = place(f, x, z);
      castleTower(k, t, 1.75, 11.7, 1, 2.1);
      drum(k, t, 0, -3, 0, 1.95, 4, MILK);
      drum(k, t, 0, 4.7, 0, 1.85, 0.3, MILK);
      for (let i = 0; i < 8; i++) {
        opening(k, facet(t, 1.75, i), 0, 5.1, { w: 0.6, h: 2.2, trim: MILK, edge: 0.1, bars: GREEN, grid: [0, 2] });
        opening(k, facet(t, 1.75, i), 0, 8.4, { w: 0.4, h: 0.4, trim: MILK, edge: 0.1, fill: '#3a3230' });
      }
    }
    const t = place(f, -48.7, -421.6);
    castleTower(k, t, 2.45, 18.2, 1, 2.4);
    drum(k, t, 0, -3, 0, 2.7, 4, MILK);
    drum(k, t, 0, 4.7, 0, 2.6, 0.3, MILK);
    for (let i = 0; i < 8; i++) {
      const side = facet(t, 2.45, i);
      opening(k, side, 0, 12, { w: 0.85, h: 2.6, arch: 'round', trim: '#a04d3a', edge: 0.3, bars: GREEN, grid: [1, 2], sill: MILK });
      opening(k, side, 0, 9, { w: 0.4, h: 1.2, arch: 'round', trim: '#a04d3a', edge: 0.1, fill: '#33302f' });
      opening(k, side, 0, 5.2, { w: 0.85, h: 2.2, arch: 'round', trim: '#a04d3a', edge: 0.15, bars: GREEN, grid: [1, 1] });
    }
    opening(k, facet(t, 2.45, 1), 0, 0.2, { w: 1.1, h: 3.2, trim: MILK, edge: 0.35, fill: GREEN, bars: '#2b6638', grid: [1, 2], out: 0.3 });
    pole(k, t, 0, 17.4, 0, 6.5);
  },
  moving: [flying((f) => squareFrame(f, BRANNVAKT)(-48.7, 23.9, -421.6))],
};

const KASERNA = [155.3, -433.4] as const;
export const kaserna: Landmark = {
  name: 'Kaserna i Kirkegata',
  at: KASERNA,
  base: 6.5,
  replaces: [134658736],
  reach: 25,
  build(k, ground) {
    const f = squareFrame(ground, KASERNA), roof = '#8b979b', pale = '#dccbb0', wall = '#a4604b';
    k.box(f, -52.8, -3, -453.3, 11.9, 11.3, 26.2, wall);
    k.box(f, -68.4, -3, -460.7, 19, 11.3, 12, wall);
    hipped(k, f, -68.4, 8.3, -460.7, 19, 12, 3.2, roof);
    hipped(k, f, -52.8, 8.3, -453.3, 11.9, 26.2, 3.4, roof);
    const east = place(f, -46.85, -453.3, 1, 0), sash: Opening = { w: 1.15, h: 2.4, trim: pale, edge: 0.18, bars: '#dfe3dc', grid: [1, 2], sill: pale };
    for (const y of [0.7, 4.2, 7.9]) k.box(east, 0, y, 0.05, 26.2, 0.3, 0.3, pale);
    k.box(east, 0, -3, 0.1, 26.3, 3.9, 0.3, GRANITE);
    for (const x of [-10.8, -8, -5.2, 5.2, 8, 10.8]) for (const y of [1.4, 5]) opening(k, east, x, y, sash);
    k.box(east, 0, -3, 0.2, 7, 11.4, 0.8, wall);
    k.poly(east, wall, [[-3.5, 8.4, 0.6], [3.5, 8.4, 0.6], [0, 12.2, 0.6]]);
    k.quad(roof, east(-3.7, 8.2, 0.7), east(0, 12.3, 0.7), east(0, 11.4, -6), east(-3.7, 8.2, -1.5));
    k.quad(roof, east(3.7, 8.2, 0.7), east(0, 12.3, 0.7), east(0, 11.4, -6), east(3.7, 8.2, -1.5));
    for (const s of [-1, 1]) {
      k.beam(east, [s * 3.7, 8.2, 0.7], [0, 12.4, 0.7], 0.4, pale);
      k.box(east, s * 3.35, 0, 0.6, 0.5, 8.4, 0.3, pale);
    }
    k.box(east, 0, 12.2, 0.7, 0.7, 0.9, 0.5, pale);
    for (const x of [-1.5, 1.5]) {
      opening(k, east, x, 0.6, { ...sash, w: 1.4, h: 3, arch: 'round', out: 0.6 });
      opening(k, east, x, 4.9, { ...sash, h: 2.6, arch: 'round', out: 0.6 });
    }
    for (const x of [-0.5, 0.5]) opening(k, east, x, 8.7, { ...sash, w: 0.7, h: 1.6, arch: 'round', out: 0.6 });
    row(k, place(f, -52.8, -440.2), [-3, 0, 3], 5, sash);
    k.box(f, -55, 10.5, -446, 1.1, 2.6, 1.1, wall);
  },
};

const FOUNTAIN = [125, -295] as const;
export const fountain: Landmark = {
  name: 'St. Hallvard-fontenen',
  at: FOUNTAIN,
  base: 3.6,
  reach: 9,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.455, 0.89), stone = '#c9b49a', wet = '#a98f73', water = '#7fae98';
    drum(k, f, 0, -3, 0, 8, 3.35, '#b8ada0', 8, 10);
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) * Math.PI) / 5, side = place(f, Math.sin(a) * 7, Math.cos(a) * 7, Math.sin(a), Math.cos(a));
      k.box(side, 0, 0.3, 0, 4.5, 0.65, 0.7, '#c4baad');
      const inner = place(f, Math.sin(a) * 4.7, Math.cos(a) * 4.7, Math.sin(a), Math.cos(a));
      k.quad(stone, inner(-1.4, 0.75, -0.35), inner(1.4, 0.75, -0.35), inner(1.55, 2.35, 0), inner(-1.55, 2.35, 0));
      k.box(inner, 0, 2.3, -0.15, 3.2, 0.2, 0.45, '#d8c6ad');
      k.quad(wet, inner(-1.25, 0.95, -0.22), inner(1.25, 0.95, -0.22), inner(1.35, 2.15, 0.03), inner(-1.35, 2.15, 0.03));
      for (const x of i % 2 ? [-0.8, -0.1, 0.7] : [-0.5, 0.4]) {
        k.box(inner, x, 1, -0.12, 0.42, 0.75, 0.12, stone);
        k.box(inner, x + 0.06, 1.78, -0.06, 0.2, 0.22, 0.14, stone);
      }
      const b = (i * Math.PI) / 5;
      k.beam(f, [Math.sin(b) * 4.95, 2.1, Math.cos(b) * 4.95], [Math.sin(b) * 5.5, 0.7, Math.cos(b) * 5.5], 0.1, '#eef7f6', 0.2);
    }
    drum(k, f, 0, 0.68, 0, 6.8, 0.03, water, 6.8, 10);
    drum(k, f, 0, 2.2, 0, 4.7, 0.03, water, 4.7, 10);
    drum(k, f, 0, 0, 0, 1.1, 2.7, wet);
    const hull = (y: number, w: number, l: number): [number, number, number][] => [[-l, y + 0.35, 0], [-l * 0.5, y, w], [l * 0.5, y, w], [l, y + 0.35, 0], [l * 0.5, y, -w], [-l * 0.5, y, -w]];
    const rim = hull(3.3, 0.85, 1.9), keel = hull(2.6, 0.35, 1.3);
    rim.forEach((p, i) => k.quad(stone, f(...p), f(...rim[(i + 1) % 6]), f(...keel[(i + 1) % 6]), f(...keel[i])));
    k.poly(f, wet, rim.map(([x, , z]) => [x, 3.2, z] as const));
    // Hallvard and the woman he rowed out to save.
    taper(k, f, -0.35, 3.2, 0, 0.75, 0.6, 1.2, 0.6, 0.45, stone);
    taper(k, f, -0.35, 4.4, 0, 0.6, 0.45, 0.95, 0.85, 0.5, stone);
    k.ball(f, -0.28, 5.65, 0, 0.25, stone, 0.32, 6, 4);
    taper(k, f, 0.4, 3.2, 0, 0.9, 0.7, 1.5, 0.5, 0.45, stone);
    taper(k, f, 0.35, 4.7, 0, 0.5, 0.45, 0.55, 0.6, 0.45, stone);
    k.ball(f, 0.3, 5.42, 0, 0.25, stone, 0.3, 6, 4);
    k.beam(f, [-0.7, 5, 0.25], [0.45, 4.75, 0.38], 0.2, stone);
    k.beam(f, [0.7, 5, 0.2], [-0.3, 4.55, 0.4], 0.18, stone);
  },
  moving: [{
    build(k, f) {
      for (let i = 0; i < 10; i++) {
        const a = ((i + 0.5) * Math.PI) / 5, x = Math.sin(a), z = Math.cos(a);
        for (let j = 0; j < 5; j++) {
          const r = (t: number) => 4.3 - 2.1 * t, y = (t: number) => 2.3 + 2.6 * t * (1 - t);
          k.beam(f, [x * r(j / 5), y(j / 5), z * r(j / 5)], [x * r((j + 1) / 5), y((j + 1) / 5), z * r((j + 1) / 5)], 0.07, '#f2fbfb');
        }
      }
    },
    update(object, seconds) {
      object.scale.y = 1 + Math.sin(seconds * 2.4) * 0.03;
      object.rotation.y = Math.sin(seconds * 9) * 0.01;
    },
  }],
};

const STAGE = [153, -364] as const;
export const stage: Landmark = {
  name: 'Seilscenen på Bragernes torg',
  at: STAGE,
  base: 5,
  reach: 14,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.455, 0.89), sail = '#f3f1ea', steel = '#c9ced0';
    k.box(f, 0, -3, 0, 17, 3.9, 9.5, '#b4a99b');
    for (let i = 0; i < 3; i++) k.box(f, 0, -3, 4.75 + i * 0.4, 17, 3.6 - i * 0.3, 0.8, '#c3b9aa');
    const height = (u: number, v: number) => 3.4 + 1.5 * Math.max(0, 1 - Math.hypot((Math.abs(u) - 0.45) * 2.4, v * 1.3)) + 0.5 * (u * u + v * v) * 0.5;
    const at = (i: number, j: number) => {
      const u = i / 6 - 1, v = j / 3 - 1;
      return f(u * 9.6 * (1 - 0.13 * (1 - v * v)), height(u, v), v * 5.6 * (1 - 0.16 * (1 - u * u)));
    };
    for (let i = 0; i < 12; i++) for (let j = 0; j < 6; j++) k.quad(sail, at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), 0.94 + (j % 2) * 0.04);
    for (const s of [-1, 1]) for (const v of [-1, 1]) {
      k.beam(f, [s * 11, -0.4, v * 6.3], [s * 10, 8.2, v * 5.9], 0.24, steel, 0.16);
      k.beam(f, [s * 10, 8.1, v * 5.9], [s * 9.6, height(1, 1), v * 5.6], 0.06, steel);
      k.beam(f, [s * 10, 8.1, v * 5.9], [s * 13, -0.3, v * 7.4], 0.06, steel);
      k.beam(f, [s * 10, 8.1, v * 5.9], [s * 4.4, 4.9, 0], 0.05, steel);
    }
  },
};


