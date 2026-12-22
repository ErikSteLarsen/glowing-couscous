import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { around, band, bays, cross, drum, opening, place, prism, row, taper, type Opening, type Spot } from './drammen-old-town-parts';

const IRON = '#2d3134', BOARD = '#eeece4', WHITE = '#fbfaf5', TILE = '#9d523d', COPPER = '#7db49c';
const tall: Opening = { w: 1.6, h: 3, trim: WHITE, edge: 0.22, fill: '#3b4850', bars: WHITE, grid: [2, 3], sill: WHITE };

function battens(k: Shapes, f: Frame, w: number, high: number) {
  const n = Math.round(w / 0.95);
  for (let i = 0; i <= n; i++) k.box(f, -w / 2 + (i * w) / n, 0.6, 0.03, 0.09, high - 0.7, 0.08, '#dcd9ce');
}

export const stromsgodsetKirke: Landmark = {
  name: 'Strømsgodset kirke',
  at: [-878.1, -215.3],
  base: 13.7,
  replaces: [165426165],
  reach: 16,
  build(k, ground) {
    const f = place(ground, 0, 0, -0.022, 1), w = 12.7, eaves = 5;
    k.box(f, 0.3, -3, -0.1, 18.2, 3.6, w + 0.2, '#a19a90');
    k.box(f, 0.3, -3, -0.1, 18, eaves + 3, w, BOARD);
    k.roof(f, 0.3, eaves, -0.1, 18, 5.2, w, TILE, BOARD);
    k.box(f, 9.6, -3, 0, 3.9, eaves + 2.4, 10.1, BOARD);
    k.roof(f, 9.6, eaves - 0.6, 0, 3.9, 3.8, 10.1, TILE, BOARD);
    for (const s of [-1, 1]) {
      const side = place(f, 0.3, -0.1 + (s * w) / 2, 0, s);
      battens(k, side, 18, eaves);
      row(k, side, bays(5, 15.5, s * -0.4), 1.2, tall);
      k.box(side, 0, eaves - 0.3, 0.1, 18, 0.3, 0.3, WHITE);
      opening(k, place(f, 11.55, s * 2.6, 1, 0), 0, 1.4, { ...tall, w: 1.2, h: 2.4 });
    }
    k.box(f, 4, 9, -2, 0.9, 2, 0.9, '#7d5a4c');
    const t = place(f, -11.2, 0), tw = 5.5, top = 12.6;
    k.box(t, 0, -3, 0, tw + 0.15, 3.7, tw + 0.15, '#a19a90');
    k.box(t, 0, -3, 0, tw, top + 3, tw, BOARD);
    for (const side of around(t, tw, tw)) {
      battens(k, side.f, tw, top);
      row(k, side.f, [-0.45, 0.45], 9.6, { w: 0.75, h: 1.2, trim: WHITE, edge: 0.14, fill: '#4a4e50' });
      for (const s of [-1, 1]) k.box(side.f, s * (tw / 2 - 0.1), 0, 0.06, 0.24, top, 0.12, WHITE);
    }
    const door = place(t, -tw / 2, 0, -1, 0);
    opening(k, door, 0, 0.2, { w: 1.7, h: 2.7, trim: WHITE, edge: 0.3, fill: '#5c6f6a', bars: '#48574f', grid: [1, 2] });
    k.roof(door, 0, 3.4, 0.5, 2.6, 0.9, 1.1, TILE, WHITE, 'z');
    opening(k, door, 0, 5.4, { w: 0.9, h: 1.5, trim: WHITE, edge: 0.16, bars: WHITE });
    k.box(t, 0, top - 0.1, 0, tw + 1.1, 0.2, tw + 1.1, WHITE);
    taper(k, t, 0, top + 0.1, 0, tw + 1.2, tw + 1.2, 2, 2.3, 2.3, COPPER);
    taper(k, t, 0, top + 2.1, 0, 2.2, 2.2, 8.9, 0.12, 0.12, COPPER);
    opening(k, place(t, 0, 1, 0, 1), 0, top + 2.6, { w: 0.7, h: 0.9, fill: '#4c5a52' });
    cross(k, t, 0, top + 11, 0, 1.4, IRON);
  },
};

const BRICK = '#a5664f', CAP = '#6f4a3d';
/** A round-ended brick drum with a thin metal rim. */
function silo(k: Shapes, f: Frame, x: number, z: number, r: number, high: number) {
  drum(k, f, x, -3, z, r, high + 3, BRICK, r, 18);
  drum(k, f, x, high - 0.05, z, r + 0.12, 0.22, CAP, r + 0.12, 18);
}

export const assidenKirke: Landmark = {
  name: 'Åssiden kirke',
  at: [-3231.8, -1688.5],
  base: 10,
  replaces: [51678276, 558321436, 991307647],
  reach: 58,
  build(k, ground) {
    const f = place(ground, 0, 0, 0.573, -0.819);
    const hall: Spot[] = [[5, -7], [5, 7.8], [-13.5, 8.4], [-13.5, -6]];
    prism(k, f, hall, -3, 10.2, BRICK, '#85817b');
    band(k, f, hall, 10.1, 0.22, CAP, 0.12);
    const low: Spot[] = [[20.4, -6], [20.4, 7.8], [4.8, 7.8], [4.8, -6]];
    prism(k, f, low, -3, 6.2, BRICK, '#85817b');
    band(k, f, low, 6.1, 0.22, CAP, 0.12);
    silo(k, f, -13.4, 1.3, 7.1, 12.4);
    silo(k, f, -10.9, -7.1, 2.6, 11.2);
    silo(k, f, -5.4, -7.3, 3, 9.8);
    silo(k, f, 1, -7.4, 3.9, 8.3);
    // Tall slits of glass where one round wall slips behind the next.
    for (const [x, z, high] of [[-8.2, -9, 9.4], [-2.6, -9, 7.9], [-14.2, -6.9, 10.6]] as const) k.box(f, x, 0, z, 0.5, high, 0.9, '#5d7d8a');
    const parish: Spot[] = [[-16.7, -10.7], [-11.4, -1.8], [-9.3, -0.8], [-6.5, -1], [-4.8, 0.9], [2.1, 10], [3.6, 11.7], [2.1, 12.9], [2.1, 14.8], [6.9, 18.5], [15.6, 5.7], [9.5, 1.6], [-2.1, -11.6], [-6.2, -16.6]];
    prism(k, place(ground, -28.2, -23.9), parish, -3, 5.6, BRICK, '#85817b');
    band(k, place(ground, -28.2, -23.9), parish, 5.5, 0.2, CAP, 0.12);
    row(k, place(f, 12, -6, 0, -1), [-5, -2.5, 3, 5.5], 1, { w: 1.7, h: 2.3, trim: '#4a3a33', edge: 0.12, bars: '#4a3a33', grid: [1, 0] });
    row(k, place(f, 12, 7.8, 0, 1), bays(6, 14), 1, { w: 1.7, h: 2.3, trim: '#4a3a33', edge: 0.12, bars: '#4a3a33', grid: [1, 0] });

    const t = place(ground, -14.5, 6.7, -0.55, 0.85), w = 5.1, top = 17.6, r = w / 2;
    k.box(t, 0, -3, 0, w, top + 3, w, BRICK);
    opening(k, place(t, 0, w / 2), 1, 0.1, { w: 1, h: 2.2, fill: '#3b332f' });
    // The open copper vault over the bells.
    for (let j = 0; j < 10; j++) {
      const at = (i: number, q: number, z: number) => t(-Math.cos((i * Math.PI) / 10) * q, top + Math.sin((i * Math.PI) / 10) * q, z);
      k.quad(COPPER, at(j, r + 0.1, r), at(j + 1, r + 0.1, r), at(j + 1, r + 0.1, -r), at(j, r + 0.1, -r));
      k.quad('#6b4537', at(j, r - 0.35, r), at(j + 1, r - 0.35, r), at(j + 1, r - 0.35, -r), at(j, r - 0.35, -r));
      for (const z of [-r, r]) k.quad(BRICK, at(j, r + 0.1, z), at(j + 1, r + 0.1, z), at(j + 1, r - 0.35, z), at(j, r - 0.35, z));
    }
    k.beam(t, [-r + 0.3, top + 0.7, 0], [r - 0.3, top + 0.7, 0], 0.18, IRON);
    for (const x of [-0.8, 0.8]) k.pillar(t, x, top + 0.05, 0, 0.5, 0.65, '#8b7440', 0.2, 8);
    cross(k, t, 0, top + r, 0, 1.6, IRON);
  },
};
