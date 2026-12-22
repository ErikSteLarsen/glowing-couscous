import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { HOSPITAL, PLOTS, type Outline } from './drammen-new-outlines';
import { belt, block, grow, lettering, lid, panel, rect, rows, walls, windows } from './drammen-new-parts';
import { stand } from './drammen-union';

/** The tall houses around the station, the public offices and the new hospital. */
function business(k: Shapes, f: Frame) {
  const brick = '#54423a', panes = { tint: '#8ba0a8', other: '#c0cccd' };
  const high: Outline = [[-14.2, -28.8], [8, -7.4], [-7.8, 5.3], [-10.3, 7.3], [-25.6, -7.5]], low: Outline = [[15.4, -2], [27.2, 11.1], [11.1, 27.8], [0.5, 17.6], [2.3, 15]];
  for (const [o, floors, h] of [[high, 11, 40.5], [low, 8, 32]] as const) {
    block(k, f, o, -3, h, brick);
    windows(k, f, o, { rows: rows(4.6, (h - 5) / floors, floors, 2.2), bay: 2.3, w: 1.15, stagger: 0.5, ...panes });
    windows(k, f, o, { rows: [{ y: 0.3, h: 3.2 }], bay: 3.4, w: 2.9, tint: '#5e747e' });
    block(k, f, grow(o, -4), h, h + 2.6, '#6b5a51');
  }
  const link: Outline = [[8, -7.4], [15.4, -2], [2.3, 15], [-7.8, 5.3]];
  block(k, f, link, -3, 29, '#3d5560');
  windows(k, f, link, { rows: rows(0.6, 3.5, 8, 3.1), bay: 2, w: 1.85, tint: '#6d9fb4', other: '#92bccb' });
}
function stationHotel(k: Shapes, f: Frame) {
  const rust = '#a45a33', o: Outline = [[-27.1, -3.3], [-10.7, -29.5], [10, -11.3], [5.1, -6.6], [-5.9, 6.1], [-10.3, 11.5]];
  // The roof climbs from the river side to the south.
  const top = (p: Outline[number]) => 43 + (p[1] + 9) * 0.13;
  o.forEach((a, i) => { const b = o[(i + 1) % o.length]; k.quad(rust, f(a[0], -3, a[1]), f(b[0], -3, b[1]), f(b[0], top(b), b[1]), f(a[0], top(a), a[1])); });
  k.poly(f, '#6b5a50', [o[0], o[1], o[2], o[5]].map((p) => [p[0], top(p), p[1]] as const));
  windows(k, f, o, { rows: rows(4.8, 2.75, 13, 1.95), bay: 2.4, w: 0.95, tint: '#34434b', other: '#e0a565', stagger: 0.8 });
  windows(k, f, o, { rows: [{ y: 0.3, h: 3.6 }], bay: 3, w: 2.7, tint: '#50646e' });
  const hall: Outline = [[11, -1.3], [14.3, -5.1], [29.7, 11.2], [8.2, 27.5], [-3.5, 15.2]];
  walls(k, f, hall, -3, 17, '#dfe3e4');
  lid(k, f, hall, 17, '#8b9295');
  windows(k, f, hall, { rows: [{ y: 0.4, h: 3.2 }, { y: 11, h: 1.6 }], bay: 5, w: 4.4, tint: '#64808c' });
}
function skistad(k: Shapes, f: Frame) {
  const o = PLOTS.skistad.outline;
  block(k, f, o, -3, 44.5, '#a8a196');
  windows(k, f, o, { rows: rows(3.6, 2.72, 15, 1.4), bay: 3, w: 1.9, tint: '#46565f', other: '#73858c', least: 2.5 });
  for (let n = 0; n < 15; n++) for (const i of [2, 5, 8]) panel(k, f, o[i], o[i + 1], 0.5, 6, { y: 3.1 + n * 2.72, h: 1.05 }, '#cbc5b9', 1.1);
  belt(k, f, o, 44, 0.7, '#8d867c', 0.3);
  block(k, f, grow(o, -4.5), 44.5, 46.6, '#7d776e');
}
function politi(k: Shapes, f: Frame) {
  const o = PLOTS.politi.outline, brick = '#8f5847';
  block(k, f, o, -3, 18.2, brick);
  windows(k, f, o, { rows: rows(4.4, 3.45, 4, 1.8), bay: 2.7, w: 2.1, tint: '#55707d', other: '#7f9aa5', least: 2.4 });
  windows(k, f, o, { rows: [{ y: 0.5, h: 2.8 }], bay: 2.7, w: 2.4, tint: '#3f535d', least: 2.4 });
  belt(k, f, o, 17.9, 0.4, '#c9c6bd', 0.25);
  const loft = grow(o, -2.6);
  block(k, f, loft, 18.2, 21.4, '#68747a');
  windows(k, f, loft, { rows: [{ y: 18.9, h: 1.9 }], bay: 2.6, w: 2.3, tint: '#8fb0bd', least: 2.4 });
  belt(k, f, loft, 21.2, 0.3, '#dcdad2', 0.9);
  lettering(k, f, o[29], o[0], 15.9, 1.2, 'POLITI', '#f4f3ee');
}
function fylkeshuset(k: Shapes, f: Frame) {
  const o = PLOTS.fylkeshuset.outline, stone = '#8d8070', pipe = '#dfe3e6';
  block(k, f, o, -3, 22.2, stone);
  windows(k, f, o, { rows: rows(3.4, 3.1, 6, 1.3), bay: 6, w: 1, only: [0, 2], tint: '#45535a' });
  windows(k, f, o, { rows: rows(3.2, 3.1, 6, 1.55), bay: 1.6, w: 1.45, only: [1, 7], tint: '#4b6470', other: '#c9d2d3' });
  // Pairs of tall white pipes run up both long fronts.
  for (const i of [1, 7]) {
    const a = o[i], b = o[(i + 1) % 8], long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let n = 0; n <= 7; n++) for (const s of [0.3, 0.75]) {
      const u = Math.min(long - 0.2, (n * (long - 1.1)) / 7 + s);
      panel(k, f, a, b, u - 0.12, u + 0.12, { y: 0, h: 22 }, pipe, 0.5);
      panel(k, f, a, b, u - 0.12, u + 0.12, { y: 0, h: 22 }, '#b7bdc1', 0.3);
    }
  }
  belt(k, f, o, 0, 2.6, '#4b4640', 0.06);
  block(k, f, grow(o, -4), 22.2, 25.2, '#7d7163');
  // The low council wing on the east side.
  const wing = PLOTS.council.outline.map(([x, z]) => [x + PLOTS.council.at[0] - PLOTS.fylkeshuset.at[0], z + PLOTS.council.at[1] - PLOTS.fylkeshuset.at[1]] as const);
  block(k, f, wing, -3, 8.9, stone);
  windows(k, f, wing, { rows: [{ y: 0.4, h: 3.4 }], bay: 2.8, w: 2.3, tint: '#4b6470', least: 2.5 });
  windows(k, f, wing, { rows: [{ y: 0, h: 8.7 }], bay: 5.6, w: 0.3, tint: pipe, out: 0.3, least: 5 });
}

/** One entry for the whole hospital, around the crossing of its white towers. */
const HEART = [1791, 21.1] as const;
function hospital(k: Shapes, f: Frame) {
  const white = '#e9ebea', looks: Record<number, readonly [number, string, string]> = {
    1422517303: [20.2, white, '#5f7682'], 1422517304: [14.4, '#94543f', '#5f7682'], 1422517315: [14.4, '#94543f', '#5f7682'], 1422517319: [15, '#b48a43', '#4c5b60'], 1422517316: [11, '#a9b0b2', '#5f7682'],
  };
  for (const plot of HOSPITAL) {
    const [h, wall, glass] = looks[plot.id] ?? [14, '#a8c3cc', '#7fa6b5'], o = plot.outline.map(([x, z]) => [x + plot.at[0] - HEART[0], z + plot.at[1] - HEART[1]] as const);
    block(k, f, o, -3, h, wall);
    windows(k, f, o, { rows: rows(1, 3.7, Math.floor(h / 3.7), 1.8), bay: 4.2, w: h === 15 ? 3.9 : 2.3, tint: glass, other: '#8ea6af', least: 4 });
  }
  const along = Math.atan2(29.8, -36), cross = along + Math.PI / 2;
  for (const o of [rect(1, 0, 96, 17, along), rect(21, -23, 82, 17, cross), rect(-21, 19, 90, 17, cross)]) {
    walls(k, f, o, 20, 41, white);
    lid(k, f, o, 41, '#9aa1a3');
    windows(k, f, o, { rows: rows(21.4, 3.75, 5, 1.9), bay: 3.6, w: 1.7, tint: '#556a75', other: '#8ea6af' });
    block(k, f, grow(o, -4.5), 41, 43.6, '#7b8487');
  }
}
export const towers: readonly Landmark[] = [
  stand('Station business centre', PLOTS.business, business),
  stand('Station hotel', PLOTS.stationHotel, stationHotel, [595429579, 861144110, 861144111]),
  stand('Skistadbygget', PLOTS.skistad, skistad),
  stand('Politihuset', PLOTS.politi, politi),
  { ...stand('Fylkeshuset', PLOTS.fylkeshuset, fylkeshuset, [PLOTS.council.id]), reach: 42 },
  { name: 'Drammen sykehus', at: HEART, base: 3.3, replaces: [...HOSPITAL.map((p) => p.id), 1422517310, 1422517312, 19465763, 19465764], reach: 275, build: hospital },
];
