import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, band, bays, clock, cross, drum, opening, place, prism, row, taper, type Spot } from './drammen-old-town-parts';

const BRICK = '#b07c69', DARK = '#8c5648', COPPER = '#74b39c', EDGE = '#5b8f7e', SLATE = '#a2a69f', PANE = '#4a5a6b', IRON = '#2c3032', WOOD = '#6d3f30';

/** A gable on a wall: a triangle with copper along both slopes. */
function gable(k: Shapes, f: Frame, y: number, w: number, h: number, depth: number) {
  const a = w / 2;
  for (const z of [0, -depth]) k.poly(f, BRICK, [[-a, y, z], [a, y, z], [0, y + h, z]]);
  for (const s of [-1, 1]) {
    k.quad(COPPER, f(s * (a + 0.15), y - 0.15, 0.2), f(0, y + h + 0.2, 0.2), f(0, y + h + 0.2, -depth), f(s * (a + 0.15), y - 0.15, -depth));
    k.beam(f, [s * (a + 0.1), y - 0.1, 0.1], [0, y + h + 0.1, 0.1], 0.28, COPPER);
  }
}

/** A stepped buttress that leans on a wall and ends in a slope. */
function buttress(k: Shapes, f: Frame, x: number, high: number, out: number, w = 0.9) {
  k.box(f, x, -3, out / 2, w, 3 + high * 0.55, out, BRICK, 0.96);
  k.box(f, x, high * 0.55, out * 0.32, w * 0.9, high * 0.45, out * 0.64, BRICK);
  for (const [y, from, to] of [[high * 0.55, out + 0.08, out * 0.6], [high, out * 0.7, 0]] as const)
    k.poly(f, COPPER, [[x - w * 0.56, y, from], [x + w * 0.56, y, from], [x + w * 0.56, y + (from - to) * 1.5, to], [x - w * 0.56, y + (from - to) * 1.5, to]]);
}

/** A small brick pinnacle with a pointed cap. */
function pinnacle(k: Shapes, f: Frame, x: number, y: number, z: number, h: number, w = 0.8, cap = COPPER) {
  k.box(f, x, y, z, w, h * 0.55, w, BRICK, 0.94);
  taper(k, f, x, y + h * 0.55, z, w * 1.2, w * 1.2, h * 0.45, 0, 0, cap);
  k.box(f, x, y + h, z, 0.08, 0.6, 0.08, IRON);
  k.box(f, x, y + h + 0.3, z, 0.36, 0.08, 0.08, IRON);
}

function portal(k: Shapes, f: Frame, w: number, h: number) {
  opening(k, f, 0, 0.2, { w, h, arch: 'point', trim: DARK, edge: 0.75, fill: '#a96b55' });
  opening(k, f, 0, 0.2, { w: w * 0.74, h: h * 0.88, arch: 'point', trim: DARK, edge: 0.22, fill: '#7f4a3c', out: 0.14 });
  k.box(f, 0, 0.2, 0.2, w * 0.56, h * 0.5, 0.3, WOOD);
  k.box(f, 0, 0.2, 0.3, 0.08, h * 0.5, 0.18, IRON);
  if (w > 2) clock(k, place(f, 0, 0.25), 0, h * 0.7, w * 0.2, PANE, WOOD);
}

function tower(k: Shapes, f: Frame) {
  const w = 7.6, sides = around(f, w, w);
  k.box(f, 0, -3, 0, w, 20.4, w, BRICK);
  for (const y of [9.2, 17.1]) k.box(f, 0, y, 0, w + 0.5, 0.35, w + 0.5, COPPER);
  k.box(f, 0, -3, 0, w + 0.5, 3.9, w + 0.5, DARK);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    const x = (a * w) / 2, z = (b * w) / 2;
    k.box(f, x, -3, z, 1.9, 12.2, 1.9, BRICK, 0.97);
    taper(k, f, x, 9.2, z, 2, 2, 0.9, 1.35, 1.35, COPPER);
    k.box(f, x, 9.8, z, 1.35, 6.7, 1.35, BRICK, 0.97);
    taper(k, f, x, 16.5, z, 1.7, 1.7, 1.6, 0.4, 0.4, COPPER);
    pinnacle(k, f, a * 3.35, 17.2, b * 3.35, 6.2, 1);
    pinnacle(k, f, a * 2.65, 24, b * 2.65, 7.6, 0.95);
  }
  k.box(f, 0, 17.3, 0, 5.9, 9.8, 5.9, BRICK);
  for (const [i, side] of around(f, 5.9, 5.9).entries()) {
    k.box(side.f, 0, 17.6, 0.3, 2.9, 3.5, 0.9, BRICK, 0.98);
    k.poly(side.f, COPPER, [[-1.6, 21.05, 0.85], [1.6, 21.05, 0.85], [1.4, 21.7, 0], [-1.4, 21.7, 0]]);
    clock(k, place(side.f, 0, 0.72), 0, 19.3, 1.25);
    opening(k, side.f, 0, 21.8, { w: 1.45, h: 5.3, arch: 'point', trim: DARK, edge: 0.4, fill: '#5e2a2a', bars: '#8c4540', grid: [1, 5] });
    gable(k, side.f, 27, 4.6, 3.9, 2.4);
    k.box(side.f, 0, 30.9, -0.1, 0.08, 1.1, 0.08, IRON);
    if (i !== 2) opening(k, sides[i].f, 0, 10.6, { w: 1.9, h: 5, arch: 'point', trim: DARK, edge: 0.5, fill: PANE, bars: DARK, grid: [1, 2], sill: COPPER });
  }
  portal(k, sides[0].f, 3.1, 6.2);
  drum(k, f, 0, 26.8, 0, 3.05, 20.4, COPPER, 0.14);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    k.beam(f, [Math.cos(a) * 3.07, 26.8, Math.sin(a) * 3.07], [Math.cos(a) * 0.15, 47.2, Math.sin(a) * 0.15], 0.17, EDGE, 0.08);
  }
  cross(k, f, 0, 47.2, 0, 2.3, IRON);
}

function turret(k: Shapes, f: Frame, x: number, z: number) {
  const w = 4.2, g = place(f, x, z);
  k.box(g, 0, -3, 0, w, 14.6, w, BRICK);
  k.box(g, 0, 7.9, 0, w + 0.35, 0.28, w + 0.35, COPPER);
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    k.box(g, (a * w) / 2, -3, (b * w) / 2, 0.95, 11.4, 0.95, BRICK, 0.96);
    pinnacle(k, g, a * 1.9, 8.2, b * 1.9, 5.8, 0.75);
  }
  for (const side of around(g, w, w)) {
    gable(k, side.f, 11.6, 3.2, 2.3, 1.7);
    opening(k, side.f, 0, 8.5, { w: 1, h: 3.4, arch: 'point', trim: DARK, edge: 0.28, fill: '#5e2a2a', bars: '#8c4540', grid: [1, 3] });
    opening(k, side.f, 0, 5.4, { w: 0.55, h: 1.6, arch: 'point', trim: DARK, fill: PANE });
  }
  portal(k, around(g, w, w)[0].f, 1.7, 3.7);
  drum(k, g, 0, 11.6, 0, 1.75, 8.2, COPPER, 0.08);
  cross(k, g, 0, 19.8, 0, 1.1, IRON);
}

function nave(k: Shapes, f: Frame) {
  const w = 18.6, front = 19.4, back = -11.2, d = front - back, z = (front + back) / 2;
  k.box(f, 0, -3, z, w, 14.4, d, BRICK);
  k.box(f, 0, -3, z, w + 0.4, 3.9, d + 0.4, DARK);
  k.roof(f, 0, 11.4, z, w, 9.6, d - 0.8, SLATE, BRICK, 'z');
  for (const [i, end] of [front - 0.3, back + 0.3].entries()) {
    for (const s of [-1, 1]) k.beam(f, [s * w * 0.54, 11, end], [0, 21.3, end], 0.55, COPPER);
    if (i) for (const x of [-1.2, 0, 1.2]) opening(k, place(f, x, back, 0, -1), 0, 15.4, { w: 0.8, h: 2.6, arch: 'point', trim: DARK, fill: PANE });
  }
  for (const s of [-1, 1]) {
    const side = place(f, (s * w) / 2, z, s, 0), xs = bays(6, d - 5);
    k.box(side, 0, 10.9, 0.2, d, 0.4, 0.5, COPPER);
    row(k, side, xs, 2.6, { w: 1.9, h: 6.9, arch: 'point', trim: DARK, edge: 0.4, fill: PANE, bars: DARK, grid: [1, 3], sill: COPPER });
    for (const x of [...xs.map((x) => x - (d - 5) / 12), xs[5] + (d - 5) / 12]) {
      buttress(k, side, x, 9.8, 1.4);
      pinnacle(k, side, x, 10.6, 0.1, 3.4, 0.7, IRON);
    }
  }
}

function choir(k: Shapes, f: Frame) {
  const apse: Spot[] = [[-5, -11], [5, -11], [5, -19.4], [2.3, -23], [-2.3, -23], [-5, -19.4]];
  prism(k, f, apse, -3, 10.8, BRICK);
  band(k, f, apse, -3, 3.9, DARK, 0.2);
  band(k, f, apse, 10.6, 0.35, COPPER, 0.3);
  k.quad(SLATE, f(-5.3, 10.8, -11), f(0, 15.8, -11), f(0, 15.8, -18.6), f(-5.3, 10.8, -19.4));
  k.quad(SLATE, f(5.3, 10.8, -11), f(0, 15.8, -11), f(0, 15.8, -18.6), f(5.3, 10.8, -19.4));
  k.face(COPPER, 1, f(-5.3, 10.8, -19.4), f(0, 15.8, -18.6), f(-2.4, 10.8, -23.3), f(-2.4, 10.8, -23.3), f(0, 15.8, -18.6), f(2.4, 10.8, -23.3), f(2.4, 10.8, -23.3), f(0, 15.8, -18.6), f(5.3, 10.8, -19.4));
  opening(k, place(f, 0, -23, 0, -1), 0, 3, { w: 1.6, h: 6, arch: 'point', trim: DARK, edge: 0.35, fill: PANE, bars: DARK });
  for (const s of [-1, 1]) {
    opening(k, place(f, s * 3.65, -21.2, s * 3.6, -2.7), 0, 3, { w: 1.6, h: 6, arch: 'point', trim: DARK, edge: 0.35, fill: PANE, bars: DARK });
    opening(k, place(f, s * 5, -17, s, 0), 0, 3, { w: 1.6, h: 6, arch: 'point', trim: DARK, edge: 0.35, fill: PANE, bars: DARK });
  }
  const sacristy = place(f, -11.6, -19.3);
  k.box(sacristy, 0, -3, 0, 8, 7, 7.6, BRICK);
  k.roof(sacristy, 0, 4, 0, 8, 3.4, 7.6, SLATE, BRICK);
  row(k, around(sacristy, 8, 7.6)[3].f, [-1.5, 1.5], 1, { w: 0.9, h: 2.4, arch: 'point', trim: DARK, fill: PANE });
  k.box(f, -6.4, -3, -16.6, 3, 6.4, 5, BRICK);
  k.box(f, 7.2, -3, -14.4, 4.6, 7, 5.4, BRICK);
  k.roof(f, 7.2, 4, -14.4, 4.6, 2, 5.4, SLATE, BRICK);
}

function bench(k: Shapes, f: Frame, x: number, z: number) {
  k.box(f, x, 0.42, z, 2.6, 0.08, 0.5, '#f6f4ee');
  for (const y of [0.62, 0.86]) k.box(f, x, y, z - 0.24, 2.6, 0.14, 0.06, '#f6f4ee');
  for (const s of [-1.1, 1.1]) k.box(f, x + s, -0.6, z, 0.1, 1.05, 0.5, '#e4e2da');
}

/** The granite landing, the broad steps down the slope, lantern posts, hedges and benches. */
function forecourt(k: Shapes, f: Frame) {
  k.box(f, 0, -3, 9, 10.4, 3.08, 11, '#b9ad9c');
  for (let i = 0; i < 7; i++) k.box(f, 0, -3, 14.7 + i * 0.42, 9.6, 2.95 - i * 0.14, 0.42, i % 2 ? '#c6bba9' : '#d3c9b6');
  for (const s of [-1, 1]) {
    k.box(f, s * 5.2, -3, 13.4, 0.7, 3.5, 5, '#a89d8d');
    k.box(f, s * 5.2, 0.5, 11.4, 0.8, 1, 0.8, '#a89d8d');
    drum(k, f, s * 5.2, 1.5, 11.4, 0.26, 3, DARK, 0.18);
    drum(k, f, s * 5.2, 4.5, 11.4, 0.4, 0.8, '#7f3d33', 0.3);
    taper(k, f, s * 5.2, 5.3, 11.4, 0.8, 0.8, 0.9, 0, 0, '#7f3d33');
    k.box(f, s * 11, -3, 9.6, 9, 4.4, 1.5, '#5d7440');
    k.box(f, s * 11, 1.3, 9.6, 8.6, 0.3, 1.2, '#6f8a4a');
    for (const x of [8.4, 11.4]) bench(k, f, s * x, 12);
  }
}

export const bragernesKirke: Landmark = {
  name: 'Bragernes kirke',
  at: [262.9, -598.5],
  base: 17.6,
  replaces: [219531600, 608344036, 608344037, 608344038, 8451332],
  reach: 41,
  build(k, ground) {
    const f = place(ground, 1.31, -0.66, -0.449, 0.893);
    nave(k, f);
    choir(k, f);
    tower(k, place(f, 0, 23.6));
    for (const s of [-1, 1]) turret(k, f, s * 7.8, 17.8);
    forecourt(k, place(f, 0, 23.6));
  },
};
