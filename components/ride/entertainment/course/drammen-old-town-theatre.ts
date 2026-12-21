import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, bays, hipped, letters, opening, place, row, taper, type Opening } from './drammen-old-town-parts';

const CREAM = '#eee0c2', ROSE = '#d6977b', ROOF = '#3d4046', FRAME = '#4f6068', DOOR = '#3a3534';
const tall: Opening = { w: 1.15, h: 2.7, arch: 'round', trim: ROSE, edge: 0.3, bars: FRAME, grid: [1, 2] };
const LOW = 9.4;

function bands(k: Shapes, f: Frame, w: number, top: number) {
  k.box(f, 0, -3, 0.08, w, 3.7, 0.3, '#b58a78');
  for (const [y, h] of [[4.7, 0.35], [5.7, 0.22], [top - 0.7, 0.7]]) k.box(f, 0, y, 0.06, w, h, 0.32, ROSE);
}
function piers(k: Shapes, f: Frame, xs: readonly number[], top: number, w = 0.7) {
  for (const x of xs) k.box(f, x, 0, 0.08, w, top, 0.4, ROSE);
}
/** A pitched roof along z with a gable towards the front. */
function hall(k: Shapes, f: Frame, w: number, y: number, h: number, front: number, back: number) {
  k.box(f, 0, y - 6, (front + back) / 2, w, 6, front - back, CREAM);
  k.roof(f, 0, y, (front + back) / 2, w, h, front - back, ROOF, CREAM, 'z');
  for (const s of [-1, 1]) k.beam(f, [s * w * 0.53, y - 0.25, front + 0.05], [0, y + h - 0.15, front + 0.05], 0.5, ROSE);
}

function front(k: Shapes, f: Frame) {
  const w = 12.6, g = place(f, 0, 0.7);
  k.box(g, 0, -3, -2, w, 13.6, 4, CREAM);
  bands(k, g, w, 10.6);
  for (const x of [-3.1, 0, 3.1]) {
    opening(k, g, x, 0.3, { w: 1.9, h: 4, arch: 'round', trim: ROSE, edge: 0.45, fill: DOOR, bars: '#5a5250', grid: [1, 2] });
    for (const s of [-1.55, 1.55]) if (Math.abs(x + s) < 2) k.box(g, x + s, 2.6, 0.5, 0.26, 0.55, 0.26, '#2b2b2d');
  }
  letters(k, g, 'DRAMMENS TEATER', 0, 5.02, 0.32, 0.62, '#3b2d29');
  row(k, g, bays(5, 9), 6.1, { ...tall, w: 1.05 });
  for (const s of [-1, 1]) {
    const x = (s * (w - 1.9)) / 2;
    k.box(g, x, -3, 0.1, 1.9, 14.8, 0.7, ROSE);
    for (const y of [4.7, 5.8, 10.2]) k.box(g, x, y, 0.15, 2.2, 0.4, 0.95, ROSE, 0.94);
    k.box(g, x, 11.8, 0.05, 1.9, 1.3, 0.7, ROSE);
    k.poly(g, ROSE, Array.from({ length: 9 }, (_, i) => [x + Math.cos((i * Math.PI) / 8) * 0.95, 13.1 + Math.sin((i * Math.PI) / 8) * 0.8, 0.4] as const));
    k.poly(g, '#efe6d6', Array.from({ length: 10 }, (_, i) => [x + Math.cos((i * Math.PI) / 5) * 0.55, 12.8 + Math.sin((i * Math.PI) / 5) * 0.55, 0.5] as const));
    for (const y of [1, 6.4]) k.box(g, x, y, 0.42, 1, 3.2, 0.14, CREAM);
  }
  const a = 5;
  k.box(g, 0, 10.5, 0.1, w - 3.4, 0.45, 0.9, ROSE);
  k.poly(g, '#c3cbcb', [[-a, 10.9, 0.2], [a, 10.9, 0.2], [0, 13.6, 0.2]]);
  for (const s of [-1, 1]) {
    k.beam(g, [s * a, 10.9, 0.3], [0, 13.7, 0.3], 0.55, ROSE);
    k.quad(ROOF, g(s * a, 11.2, 0.6), g(0, 14, 0.6), g(0, 14, -6), g(s * a, 11.2, -6));
  }
  taper(k, g, 0, 13.7, 0.2, 0.9, 0.5, 1.2, 0.35, 0.3, ROSE);
}

function sideTower(k: Shapes, f: Frame, x: number, w: number) {
  const g = place(f, x, 0.75), high = 11.4;
  k.box(g, 0, -3, -1.6, w, high + 3, 3.2, CREAM);
  bands(k, g, w, high);
  piers(k, g, [-w / 2 + 0.3, w / 2 - 0.3], high, 0.6);
  opening(k, g, 0, 0.4, { ...tall, w: 1.3, h: 3.5, fill: DOOR });
  opening(k, g, 0, 6.1, tall);
  row(k, g, [-0.8, 0, 0.8], 9.1, { ...tall, w: 0.5, h: 1.25, edge: 0.14, grid: [0, 1] });
  hipped(k, g, 0, high, -1.6, w, 3.2, 1.1, ROOF, 0.4);
}

function longSide(k: Shapes, f: Frame, dir: number) {
  const at = (v: number) => -v * dir;
  k.box(f, 0, -3, 0.03, 43.3, 3.7, 0.3, '#b58a78');
  bands(k, f, 43.3, LOW);
  piers(k, f, [21.4, 16.2, -21.4].map(at), LOW);
  row(k, f, [at(18.2), at(19.8)], 6.1, tall);
  opening(k, f, at(19), 1, { ...tall, w: 1.4, h: 2.9 });
  const arcade = [10.4, 8.4, 6.4, 4.4, 2.4, 0.4, -1.8].map(at);
  row(k, f, arcade, 6.1, { ...tall, w: 1.05 });
  row(k, f, arcade, 1, { ...tall, w: 1.05, h: 2.6 });
  for (const x of arcade) k.box(f, x + dir, 5.9, 0.1, 0.32, 2.8, 0.3, ROSE);
  k.box(f, at(4.4), 0, 0.5, 2.6, 3.9, 1, '#cc7f57');
  opening(k, f, at(4.4), 0.3, { ...tall, w: 1.4, h: 3.1, fill: DOOR, out: 1 });
  row(k, f, [-10, -12.6, -15.2, -18.6].map(at), 6.1, tall);
  row(k, f, [-10, -12.6, -15.2, -18.6].map(at), 1, { ...tall, h: 2.6 });
  sideTower(k, f, at(13.8), 4.4);
  sideTower(k, f, at(-5.55), 4.5);
}

export const theatre: Landmark = {
  name: 'Drammens Teater',
  at: [-94.8, -384.3],
  base: 4,
  replaces: [420479138],
  reach: 26,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.868, -0.496), w = 23.2;
    k.box(f, 0, -3, 0, w, LOW + 3, 43.3, CREAM);
    // Lean-to roofs round the higher hall and stage.
    taper(k, f, 0, LOW, 0, w + 0.9, 44.2, 2.6, 13, 34, ROOF);
    hall(k, f, 13.4, 13.6, 3.6, 13.5, 0);
    row(k, place(f, 0, 13.5), [-1.3, 0, 1.3], 13.5, { ...tall, w: 0.9, h: 2 });
    hall(k, f, 15.4, 16.2, 3.6, 0.5, -12.5);
    hall(k, f, 13, 12.6, 3, -12.5, -20);
    for (const v of [10.5, 3.2]) {
      const c = place(f, 7.6, v);
      k.box(c, 0, 9, 0, 1.9, 5.4, 1.9, ROSE);
      taper(k, c, 0, 14.4, 0, 1.7, 1.7, 2.1, 1.1, 1.1, '#c98467');
      k.box(c, 0, 16.5, 0, 1.5, 0.35, 1.5, ROOF);
    }
    const [face, right, , left] = around(f, w, 43.3);
    bands(k, face.f, w, LOW);
    piers(k, face.f, [-11.25, 11.25, -6.4, 6.4], LOW);
    for (const s of [-1, 1]) {
      row(k, face.f, [s * 8.2, s * 9.7], 6.1, tall);
      opening(k, face.f, s * 8.95, 1, { ...tall, w: 1.4, h: 2.9 });
      k.box(face.f, s * 10.35, 3, 0.55, 0.3, 0.6, 0.3, '#2b2b2d');
    }
    front(k, face.f);
    longSide(k, right.f, 1);
    longSide(k, left.f, -1);
  },
};
