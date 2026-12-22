import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, bays, clock, dentils, hipped, opening, place, pole, prism, row, span, type Opening, type Spot } from './drammen-old-town-parts';

const BRICK = '#a98a70', PIER = '#b7987d', CONCRETE = '#d8cfba';
const sport: Opening = { w: 3.3, h: 3.6, fill: '#51728a', bars: '#dcd9cc', grid: [3, 1], sill: CONCRETE };

/** The gymnasts' hall of the 1950s: brick piers with wide windows, and a taller block at one end. */
export const turnhallen: Landmark = {
  name: 'Turnhallen',
  at: [-299.8, 501.3],
  base: 2.9,
  replaces: [151940047],
  reach: 30,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.884, 0.468);
    k.box(f, 1, -3, 0, 30.4, 15, 18.8, BRICK);
    k.box(f, 1, 12, 0, 30.6, 0.35, 19, CONCRETE);
    k.box(f, -18.9, -3, 0, 9.6, 17.5, 19, BRICK);
    k.box(f, -18.9, 14.5, 0, 10, 0.35, 19.4, CONCRETE);
    k.box(f, -25.4, -3, -0.5, 3.6, 10.5, 6.8, BRICK);
    k.box(f, 21, -3, 0, 9.6, 7.8, 15, BRICK);
    k.box(f, 21, 4.8, 0, 9.9, 0.3, 15.3, CONCRETE);
    k.box(f, 0.8, -3, 0, 49.4, 3.8, 19.3, CONCRETE);
    for (const side of [1, -1]) {
      const long = place(f, 0, side * 9.4, 0, side), xs = bays(7, 29).map((x) => x + side);
      row(k, long, xs, 6.3, sport);
      row(k, long, xs, 1.3, { ...sport, h: 1.6 });
      for (let i = 0; i <= 7; i++) k.box(long, side - 14.5 + (i * 29) / 7, 0, 0.25, 0.75, 11, 0.7, PIER);
      k.box(long, side, 10.4, 0.25, 29.7, 0.9, 0.7, PIER);
      const end = place(long, -side * 18.9, 0.1);
      opening(k, end, side * 1.2, 11.5, { ...sport, w: 4, h: 1.5, grid: [3, 0] });
      for (const [y, w] of [[4.7, 4], [2.2, 4]] as const) opening(k, end, side * 1.2, y, { ...sport, w, h: 1.2, grid: [3, 0] });
      row(k, place(f, 21, side * 7.5, 0, side), [-3, 0, 3], 1.5, { ...sport, w: 1.9, h: 1.7, grid: [1, 1] });
    }
    const gable = place(f, -27.2, -0.5, -1, 0);
    k.box(gable, 0, 0, 0.8, 5, 0.3, 1.8, CONCRETE);
    k.box(gable, 0, 3.3, 0.9, 5.4, 0.3, 2, CONCRETE);
    opening(k, gable, 0, 0.3, { w: 3.6, h: 2.8, trim: CONCRETE, edge: 0.2, fill: '#4c5d66', bars: '#8b6a45', grid: [3, 1] });
    row(k, place(f, 25.8, 0, 1, 0), [-4.5, 0, 4.5], 1.5, { ...sport, w: 2.4, h: 1.7, grid: [2, 1] });
    pole(k, f, 13, 12.2, 8, 5);
  },
};

const RED = '#93695a', SEAL = '#a94a40', TILE = '#75503f', FRAME = '#8c4632';
const classroom: Opening = { w: 1.25, h: 2, trim: FRAME, edge: 0.12, bars: '#e9e2d4', grid: [1, 1], sill: '#c0a58d' };

/** Classroom windows in groups of three, the top row set in the red metal skirt of the roof. */
function classrooms(k: Shapes, f: Frame, width: number, skip = Infinity) {
  const xs = bays(Math.round(width / 6.2), width).filter((x) => Math.abs(x - skip) > 3.4), step = 1.5;
  k.box(f, 0, 0, 0.06, width, 0.8, 0.16, '#ab9b8a');
  for (const x of xs) {
    for (const s of [-step, 0, step]) {
      opening(k, f, x + s, 1.1, { ...classroom, h: 1.3 });
      for (const y of [4.3, 7.9, 11.5]) opening(k, f, x + s, y, classroom);
      opening(k, f, x + s, 15, { ...classroom, h: 1.8, out: 0.12 });
    }
  }
}

export const brandengen: Landmark = {
  name: 'Brandengen skole',
  at: [1038.2, 1439],
  base: 4.3,
  replaces: [442398400],
  reach: 52,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.177, -0.984);
    k.box(f, -4.7, -3, 6.1, 62.8, 17.4, 10.8, RED);
    k.box(f, -4.7, 14.4, 6.1, 63.2, 3, 11.1, SEAL);
    k.roof(f, -4.7, 17.4, 6.1, 63.8, 4.6, 11.7, TILE, RED, 'x');
    k.box(f, -40, -3, 6.1, 7.6, 14.6, 10.4, RED);
    hipped(k, f, -40, 11.6, 6.1, 7.6, 10.4, 3.4, TILE, 0.4);
    k.box(f, 20.5, -3, -14, 11.2, 17.4, 29.6, RED);
    k.box(f, 20.5, 14.4, -14, 11.5, 3, 29.8, SEAL);
    k.roof(f, 20.5, 17.4, -11.6, 12.1, 4.6, 35, TILE, RED, 'z');
    // The low arcade and hall that close the school yard.
    k.box(f, 11, -3, -21, 9.2, 13, 8.4, RED);
    k.roof(f, 11, 10, -21, 9.2, 2, 9, TILE, RED, 'x');
    for (const side of [1, -1]) row(k, place(f, 11, -21 + side * 4.2, 0, side), [-2.7, 0, 2.7], 5.6, { w: 1.6, h: 2.8, bars: '#efe9da', trim: '#efe9da', edge: 0.1, grid: [2, 3] });
    const yard = place(f, -8.5, 0.7, 0, -1), street = place(f, -4.7, 11.5);
    classrooms(k, yard, 47.6, -4.75);
    classrooms(k, street, 62.4);
    classrooms(k, place(f, 14.9, -11.9, -1, 0), 21);
    classrooms(k, place(f, 26.1, -8.8, 1, 0), 40);
    const towers = [[-3.75, 20.2], [-34.4, 13.4]] as const;
    for (const [x, high] of towers) {
      const g = place(f, x, 0.7, 0, -1);
      k.box(g, 0, -3, 0.1, 4.3, high + 3, 2.2, '#9c7160');
      k.roof(g, 0, high, -1.7, 4.5, 2.2, 6, TILE, '#9c7160', 'z');
      const front = place(g, 0, 1.2);
      k.box(front, 0, 0, 0.1, 2.5, 3.3, 0.3, '#c0a58d');
      opening(k, front, 0, 0.3, { w: 1.5, h: 2.7, arch: 'round', trim: '#c0a58d', edge: 0.25, fill: '#a33a2d', bars: '#6d251d', grid: [1, 1], out: 0.25 });
      for (const y of [5.6, 9.2, 12.8]) if (y + 2 < high) opening(k, front, 0, y, { ...classroom, w: 1.9 });
      if (high > 15) row(k, front, [-0.65, 0, 0.65], 17, { ...classroom, w: 0.45, h: 0.9, grid: [0, 0] });
    }
    for (const x of [-20, 10]) k.box(f, x, 20.6, 6.1, 1.2, 2.6, 0.9, RED);
  },
};

const PALE = '#efece2', GREY = '#a5a394', OCHRE = '#ddc590', GREEN = '#2f5a48';
const customs: Opening = { w: 1.25, h: 2.8, arch: 'round', trim: OCHRE, edge: 0.16, bars: '#3c5349', grid: [1, 1], sill: OCHRE };

/** Green half-round sunblinds over the tall windows. */
function blind(k: Shapes, f: Frame, x: number, y: number) {
  const rim = Array.from({ length: 9 }, (_, i) => ({ c: Math.cos((i * Math.PI) / 8), s: Math.sin((i * Math.PI) / 8) }));
  for (let i = 0; i < 8; i++) {
    const [a, b] = [rim[i], rim[i + 1]];
    k.quad(GREEN, f(x + a.c * 0.95, y + a.s * 0.95, 0.75), f(x + b.c * 0.95, y + b.s * 0.95, 0.75), f(x + b.c * 0.95, y + b.s * 0.95 + 0.1, 0.05), f(x + a.c * 0.95, y + a.s * 0.95 + 0.1, 0.05));
  }
}

export const tollbod: Landmark = {
  name: 'Den gamle tollboden',
  at: [1005, 965],
  base: 2.3,
  replaces: [152249945],
  reach: 17,
  build(k, ground) {
    const f = place(ground, 0, 0, 0.824, -0.567), w = 23.6, d = 18.8, high = 8.9;
    k.box(f, 0, -3, 0, w, high + 3, d, PALE);
    // The grey ground floor leans outwards like a quay wall.
    const foot: readonly Spot[] = [[-w / 2 - 0.55, -d / 2 - 0.55], [w / 2 + 0.55, -d / 2 - 0.55], [w / 2 + 0.55, d / 2 + 0.55], [-w / 2 - 0.55, d / 2 + 0.55]];
    const top = foot.map(([x, z]) => [x * 0.965, z * 0.955] as const);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      k.quad(GREY, f(foot[j][0], -3, foot[j][1]), f(foot[i][0], -3, foot[i][1]), f(top[i][0], 3.6, top[i][1]), f(top[j][0], 3.6, top[j][1]));
    }
    k.box(f, 0, 3.55, 0, w + 0.35, 0.3, d + 0.35, OCHRE);
    k.box(f, 0, high - 0.9, 0, w + 0.3, 0.9, d + 0.3, OCHRE);
    hipped(k, f, 0, high, 0, w, d, 2.6, '#6f7a5c', 0.8);
    for (const [i, { f: g, width }] of around(f, w, d).entries()) {
      dentils(k, place(g, 0, 0.15), width, high - 0.55, OCHRE, 0.6, 0.45);
      const xs = i % 2 ? [-6.2, 0, 6.2] : [-9.4, -6.6, -3.8, 3.8, 6.6, 9.4];
      row(k, g, xs, 4.2, customs);
      for (const x of xs) blind(k, g, x, 6.4);
      const base = place(g, 0, 0.45);
      for (const x of xs) opening(k, base, x, 1.1, { w: 0.8, h: 1.3, arch: 'round', trim: '#c5c2b2', edge: 0.14, out: 0.12 });
      for (const s of [-1, 1]) k.box(g, s * (width / 2 - 0.35), 3.8, 0.06, 0.25, high - 4.6, 0.25, OCHRE);
      if (i % 2) continue;
      k.box(base, 0, 0, -0.05, 2.9, 3.6, 0.5, OCHRE);
      opening(k, base, 0, 0.9, { w: 1.6, h: 2.6, arch: 'round', trim: '#cdb680', edge: 0.2, fill: GREEN, bars: '#1f4033', grid: [1, 1], out: 0.24 });
      opening(k, g, 0, 4.3, { w: 2.5, h: 2.9, arch: 'round', trim: OCHRE, edge: 0.3, fill: '#c9b37e', out: 0.1 });
      clock(k, place(g, 0, 0.25), 0, 5.8, 0.85);
      for (let s = 0; s < 4; s++) k.box(base, 0, 0, 0.6 + (3 - s) * 0.35, 4.2 - s * 0.3, 0.22 * (s + 1), 0.4 + 0.02 * s, '#b99a8c');
    }
    k.box(f, -3.5, 10.2, 0, 1.1, 2.7, 1.1, '#a45a40');
    pole(k, f, 7.5, 10.6, 0, 3.6);
  },
};

const PLASTER = '#e4d3a0', LINE = '#c9bfae', DOOR = '#5f7f92';
const bath: Opening = { w: 1.4, h: 2.3, trim: '#efe6cc', edge: 0.18, bars: '#e9e4d6', grid: [1, 2], sill: LINE };

/** The old indoor baths: plain cream plaster round a blue arched door. */
export const sentralbadet: Landmark = {
  name: 'Sentralbadet',
  at: [378, -85.5],
  base: 2.5,
  replaces: [151911588],
  reach: 44,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.533, 0.846);
    const parts = [[-15.8, -1, 16.1, 16.3, 11.9], [-14.7, 16.3, 8.3, 36.5, 11.7], [-7.8, -26, 8.6, -1, 10.6], [-16.1, -37, 18, -26, 10.4]] as const;
    for (const [x0, z0, x1, z1, high] of parts) {
      const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0];
      k.box(f, x, -3, z, w, high + 3, d, PLASTER);
      k.box(f, x, 0, z, w + 0.2, 0.9, d + 0.2, '#b9a99b');
      k.box(f, x, high - 0.5, z, w + 0.6, 0.4, d + 0.6, LINE);
      hipped(k, f, x, high, z, w, d, 1.5, '#59595a', 0.5);
    }
    const faces = [span(f, [-15.8, -1], [-15.8, 16.3]), span(f, [-14.7, 16.3], [-14.7, 36.5]), span(f, [-14.7, 36.5], [8.3, 36.5]), span(f, [8.3, 36.5], [8.3, 16.3]), span(f, [16.1, 16.3], [16.1, -1]), span(f, [8.6, -1], [8.6, -26]), span(f, [-7.8, -26], [-7.8, -1]), span(f, [-16.1, -37], [-16.1, -26]), span(f, [18, -37], [-16.1, -37])];
    for (const [i, { f: g, width }] of faces.entries()) {
      const xs = bays(Math.max(3, Math.round(width / 3.4) | 1), width);
      for (const y of [1.6, 5, 8]) row(k, g, i === 0 && y < 3 ? xs.filter((x) => Math.abs(x) > 2.4) : xs, y, { ...bath, h: y > 7 ? 1.5 : 2.3 });
    }
    const door = faces[0].f;
    k.box(door, 0, 0, 0.1, 4.6, 3.6, 0.3, LINE);
    opening(k, door, 0, 0.2, { w: 3, h: 4.1, arch: 'round', trim: LINE, edge: 0.35, fill: DOOR, bars: '#46616f', grid: [3, 2], out: 0.26 });
  },
};
