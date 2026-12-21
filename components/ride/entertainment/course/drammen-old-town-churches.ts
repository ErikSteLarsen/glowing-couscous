import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, bays, clock, cross, dentils, drum, opening, place, row, taper, type Opening } from './drammen-old-town-parts';

const IRON = '#2d3134';
/** Barge boards along a gable on a wall frame. */
function verge(k: Shapes, f: Frame, w: number, y: number, h: number, tint: string, thick = 0.35) {
  for (const s of [-1, 1]) k.beam(f, [(s * w) / 2 + s * 0.35, y - 0.25, 0.25], [0, y + h, 0.25], thick, tint);
}
/** A gabled wing; the ridge runs along the frame's z axis. */
function wing(k: Shapes, f: Frame, x: number, z: number, w: number, d: number, eaves: number, h: number, wall: string, roof: string, trim?: string) {
  k.box(f, x, -3, z, w, eaves + 3, d, wall);
  k.roof(f, x, eaves, z, w, h, d, roof, wall, 'z');
  if (trim) for (const s of [-1, 1]) verge(k, place(f, x, z + (s * d) / 2, 0, s), w, eaves, h, trim);
}

const TIMBER = '#e9e5d6', WHITE = '#fbf9f2', TILE = '#403e43', COPPER = '#72b897', EDGE = '#5b9a7e';
const pane: Opening = { w: 1.5, h: 3.1, trim: WHITE, edge: 0.2, fill: '#33424c', bars: WHITE, grid: [2, 3], sill: WHITE };

/** Upright weatherboards, drawn as thin battens. */
function battens(k: Shapes, f: Frame, w: number, high: number, slope = 0) {
  const n = Math.round(w / 1.05);
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + (i * w) / n, top = high + slope * (1 - Math.abs(x) / (w / 2)) - 0.15;
    k.quad('#d8d3c1', f(x - 0.045, 0.6, 0.065), f(x + 0.045, 0.6, 0.065), f(x + 0.045, top, 0.065), f(x - 0.045, top, 0.065));
  }
}
function porch(k: Shapes, f: Frame, w: number, d: number) {
  k.box(f, 0, -3, d / 2, w, 6, d, TIMBER);
  k.box(f, 0, 3, d / 2 + 0.1, w + 0.5, 0.35, d + 0.4, WHITE);
  k.roof(f, 0, 3.35, d / 2 + 0.1, w + 0.3, 1.1, d + 0.2, TILE, TIMBER, 'z');
  for (const s of [-1, 1]) k.box(f, s * (w / 2 - 0.2), 0, d + 0.02, 0.35, 3, 0.2, WHITE);
  opening(k, f, 0, 0.1, { w: 1.5, h: 2.4, trim: WHITE, edge: 0.18, fill: '#eceade', bars: '#b9b4a5', grid: [1, 2], out: d });
}

export const stromsoKirke: Landmark = {
  name: 'Strømsø kirke',
  at: [282.1, 595.3],
  base: 3.4,
  replaces: [139978503],
  reach: 28,
  build(k, ground) {
    const f = place(ground, 0, 0, 0.591, -0.806), across = place(f, 0, 0.3, -1, 0), eaves = 7;
    k.box(f, 1.95, -3, -0.15, 17, 3.6, 34, '#9c9488');
    k.box(f, 1.05, -3, 0.3, 37.6, 3.6, 14.3, '#9c9488');
    wing(k, f, 1.95, -0.15, 16.7, 33.7, eaves, 4.6, TIMBER, TILE, WHITE);
    wing(k, across, 0, -1.05, 14, 37.3, eaves, 4.3, TIMBER, TILE, WHITE);
    wing(k, across, 0, 20.5, 11.2, 7, 3.9, 3.2, TIMBER, TILE, WHITE);
    for (const s of [-1, 1]) {
      const end = place(f, 1.95, -0.15 + s * 16.85, 0, s);
      battens(k, end, 16.7, eaves, 4.6);
      row(k, end, [-5, 5], 1.9, pane);
      opening(k, end, 0, 8, { ...pane, w: 1.1, h: 1.1, grid: [1, 1] });
      porch(k, end, 4.4, 2.4);
      for (const t of [-1, 1]) {
        const inner = place(f, 1.95 + t * 8.35, s * 12, t, 0);
        battens(k, inner, 9.4, eaves);
        opening(k, inner, 0, 1.9, pane);
        const flank = place(f, t > 0 ? 15 : -12, s > 0 ? 7.3 : -6.7, 0, s);
        battens(k, flank, t > 0 ? 9.4 : 11, eaves);
        row(k, flank, t > 0 ? [0] : [-2.6, 2.6], 1.9, pane);
      }
    }
    const east = place(f, 19.7, 0.3, 1, 0), low = place(f, -24.1, 0.2, -1, 0);
    battens(k, east, 14, eaves, 4.3);
    row(k, east, [-4.6, 4.6], 1.9, pane);
    porch(k, east, 4.7, 3);
    battens(k, low, 11.2, 3.9, 3.2);
    row(k, low, [-2.6, 0, 2.6], 1, { ...pane, w: 1.3, h: 2.5 });
    opening(k, low, 0, 4.7, { ...pane, w: 0.9, h: 0.9, grid: [0, 0], fill: TIMBER });
    const t = place(f, 1.95, 0);
    k.box(t, 0, 8, 0, 4.8, 7.7, 4.8, TIMBER);
    for (const [i, side] of around(t, 4.8, 4.8).entries()) {
      battens(k, side.f, 4.8, 15.5);
      row(k, side.f, [-1.1, 1.1], 12.6, { w: 0.8, h: 1.9, trim: WHITE, edge: 0.14, fill: '#4d5452', bars: '#8b908b', grid: [0, 4] });
      if (i % 2) continue;
      const g = place(side.f, 0, 0.35);
      k.box(g, 0, 15.4, -1.2, 2.5, 1.9, 2.4, TIMBER);
      k.roof(g, 0, 17.3, -1.4, 2.6, 1.5, 2.8, COPPER, TIMBER, 'z');
      clock(k, g, 0, 16.7, 0.9);
      k.box(g, 0, 18.8, -0.1, 0.07, 0.8, 0.07, IRON);
    }
    taper(k, t, 0, 15.6, 0, 6, 6, 2.4, 3, 3, COPPER);
    drum(k, t, 0, 17.6, 0, 1.6, 8.8, COPPER, 0.08);
    for (let i = 0; i < 4; i++) {
      const a = i % 2 ? 1 : -1, b = i > 1 ? 1 : -1;
      k.beam(t, [a * 3, 15.7, b * 3], [a * 1.5, 18, b * 1.5], 0.14, EDGE);
    }
    cross(k, t, 0, 26.4, 0, 1.7, IRON);
  },
};

const PINK = '#b88474', SHADE = '#a3503f', DARK = '#35363b';
export const tangenKirke: Landmark = {
  name: 'Tangen kirke',
  at: [1719.1, 1367.8],
  base: 18.9,
  replaces: [284610231],
  reach: 27,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.204, -0.979), slim: Opening = { w: 1.15, h: 4.2, arch: 'round', trim: '#8f5c4f', edge: 0.28, fill: '#3b5a5c', bars: '#26393b', grid: [1, 3], sill: SHADE };
    const nave = place(f, 0, 1.45, 1, 0), length = 25, mid = 3.7, w = 14.9, eaves = 10.2, h = 4.4;
    k.box(f, mid, -3, 1.45, length + 0.4, 3.9, w + 0.4, '#9d8d84');
    wing(k, nave, 0, mid, w, length, eaves, h, PINK, DARK);
    for (const s of [-1, 1]) {
      const end = place(nave, 0, mid + (s * length) / 2, 0, s);
      verge(k, end, w, eaves + 0.2, h + 0.3, '#c59283', 0.6);
      const side = place(f, mid, 1.45 + (s * w) / 2, 0, s), xs = bays(7, length - 1);
      k.box(side, 0, eaves - 0.6, 0.1, length, 0.6, 0.35, '#a87465');
      dentils(k, side, length, eaves - 1, '#a87465', 0.9, 0.35);
      for (const x of xs) {
        opening(k, side, x, 3.4, slim);
        k.box(side, x - 1.75, -3, 0.25, 0.6, 9.3, 0.5, PINK, 0.95);
        k.poly(side, SHADE, [[x - 2.1, 6.3, 0.56], [x - 1.4, 6.3, 0.56], [x - 1.4, 7.1, 0.07], [x - 2.1, 7.1, 0.07]]);
      }
    }
    const apse = place(f, -9.4, 1.4);
    drum(k, apse, -2.6, -3, 0, 5.9, 12.2, PINK, 5.9, 14);
    k.box(apse, 0.4, -3, 0, 6, 12.2, 11.8, PINK);
    drum(k, apse, -2.6, 8.6, 0, 6.1, 0.7, '#a87465', 6.1, 14);
    drum(k, apse, -2.6, 9.3, 0, 6.3, 3.1, DARK, 0.1, 14);
    k.roof(place(apse, 0.5, 0, 1, 0), 0, 9.3, 0, 11.9, 3.1, 6, DARK, undefined, 'z');
    for (const a of [-2.3, -1.4, 1.4, 2.3, Math.PI]) opening(k, place(apse, -2.6 + Math.cos(a) * 5.78, Math.sin(a) * 5.78, Math.cos(a), Math.sin(a)), 0, 3.4, slim);
    k.box(f, -10, -3, -9.6, 9.2, 8, 8.2, PINK);
    k.roof(f, -10, 5, -9.6, 9.2, 2.4, 8.2, DARK, PINK);
    row(k, place(f, -14.6, -9.6, -1, 0), [-2, 2], 1.4, { ...slim, h: 2.4, grid: [1, 1] });

    const t = place(f, 18.1, 1.1), tw = 6.6, gable = 19;
    k.box(t, 0, -3, 0, tw, gable + 3, tw, PINK);
    k.box(t, 0, -3, 0, tw + 0.5, 4.2, tw + 0.5, '#9d8d84');
    for (const y of [10.8, 14]) k.box(t, 0, y, 0, tw + 0.3, 0.3, tw + 0.3, '#a87465');
    for (const [i, side] of around(t, tw, tw).entries()) {
      k.poly(side.f, PINK, [[-tw / 2, gable, 0], [tw / 2, gable, 0], [0, gable + 4.4, 0]]);
      k.quad(COPPER, side.f(-tw / 2 - 0.2, gable - 0.2, 0.25), side.f(0, gable + 4.7, 0.25), side.f(0, gable + 4.7, -tw / 2), side.f(-tw / 2 - 0.2, gable - 0.2, 0));
      k.quad(COPPER, side.f(tw / 2 + 0.2, gable - 0.2, 0.25), side.f(0, gable + 4.7, 0.25), side.f(0, gable + 4.7, -tw / 2), side.f(tw / 2 + 0.2, gable - 0.2, 0));
      verge(k, side.f, tw - 0.6, gable, 4.6, EDGE, 0.3);
      clock(k, side.f, 0, 18.5, 0.95, i % 2 ? '#f3efe4' : '#33506b', i % 2 ? '#23262b' : '#e9e3d2');
      row(k, side.f, [-0.55, 0.55], 14.7, { ...slim, w: 0.75, h: 2.3, edge: 0.16, grid: [0, 2], sill: undefined });
      opening(k, side.f, 0, 21, { w: 0.4, h: 1, fill: '#3a2f2c' });
      opening(k, side.f, 0, 11.6, { ...slim, w: 0.5, h: 1.6, grid: [0, 0], sill: undefined });
    }
    const door = around(t, tw, tw)[1].f;
    k.box(door, 0, -3, 0.4, 3.6, 8, 0.9, PINK);
    k.roof(door, 0, 5, 0.4, 3.8, 1.8, 1, COPPER, PINK, 'z');
    opening(k, door, 0, 0.2, { ...slim, w: 1.9, h: 4, fill: '#5b3a2c', grid: [1, 1], out: 0.85 });
    drum(k, t, 0, 20.2, 0, 3, 19, COPPER, 0.08);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      k.beam(t, [Math.cos(a) * 3, 20.2, Math.sin(a) * 3], [Math.cos(a) * 0.1, 39.2, Math.sin(a) * 0.1], 0.15, EDGE, 0.06);
    }
    cross(k, t, 0, 39.2, 0, 1.7, IRON);
  },
};
