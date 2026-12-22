import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { shift } from './riverside-parts';
import { PLOTS, type Outline } from './drammen-new-outlines';
import { belt, block, lettering, panel, rect, rows, walls, windows } from './drammen-new-parts';
import { stand } from './drammen-union';

/** Sports halls, the football ground and the shopping centres. */
function drammenshallen(k: Shapes, f: Frame) {
  const o = PLOTS.hall.outline, turn = Math.atan2(66, 62.7), wall = '#c8c2b4';
  block(k, f, [o[0], o[1], o[2], o[3], o[4], o[5], o[6], o[7], [-48.7, -4.5]], -3, 3.6, '#8b5a48', '#83888a');
  windows(k, f, o, { rows: [{ y: 0.8, h: 2 }], bay: 4, w: 3.2, tint: '#566a74', only: [1, 2, 0] });
  // The big hall: a broad folded roof over a hall 66 by 91 metres.
  const g = shift(f, 8.4, 0, 9, turn), half = 33.2, long = 45.5;
  const fold: ReadonlyArray<readonly [number, number]> = [[-half, 4.2], [-22, 9.6], [-9, 14], [0, 15.2], [9, 14], [22, 9.6], [half, 4.2]];
  walls(k, g, rect(0, 0, long * 2, half * 2), -3, 4.2, wall);
  for (let i = 0; i + 1 < fold.length; i++) {
    const [a, y] = fold[i], [b, h] = fold[i + 1];
    k.quad(i % 2 ? '#5d666b' : '#687278', g(-long - 1, y + 0.2, a), g(long + 1, y + 0.2, a), g(long + 1, h + 0.2, b), g(-long - 1, h + 0.2, b));
    for (const x of [-long, long]) k.quad(wall, g(x, 4, a), g(x, 4, b), g(x, h, b), g(x, y, a));
  }
  for (let n = -4; n <= 4; n++) for (const v of [-1, 1]) k.box(g, n * 10.5, 0, v * (half + 0.4), 0.7, 5, 0.9, '#a49d8e');
  const ends = rect(0, 0, long * 2, half * 2);
  for (const i of [1, 3]) {
    for (let n = 0; n < 12; n++) panel(k, g, ends[i], ends[(i + 1) % 4], 12 + n * 3.6, 15.2 + n * 3.6, { y: 0.4, h: 3 }, n % 3 ? '#566a74' : '#7d949e', 0.12);
    lettering(k, g, ends[i], ends[(i + 1) % 4], 6.4, 2, 'DRAMMENSHALLEN', '#5a3a30');
  }
}
/** The football ground: its main stand on the south-west side, the pitch, goals and floodlights. */
function stadium(k: Shapes, f: Frame) {
  const g = shift(f, 0, 0, 0, Math.atan2(85, 58)), seats = ['#2b4f9e', '#26468c'];
  k.box(g, 0, -0.3, 0, 104, 0.42, 67, '#4e8a45');
  for (let n = 0; n < 5; n++) k.box(g, -41.6 + n * 20.8, 0.12, 0, 10.4, 0.05, 66, '#5b9a4f');
  for (const [x, z, w, d] of [[0, -33, 102, 0.2], [0, 33, 102, 0.2], [0, 0, 0.2, 66], [-51, 0, 0.2, 66], [51, 0, 0.2, 66], [-34.5, 0, 0.2, 40], [34.5, 0, 0.2, 40], [-43, -20, 17, 0.2], [-43, 20, 17, 0.2], [43, -20, 17, 0.2], [43, 20, 17, 0.2]]) k.box(g, x, 0.18, z, w, 0.04, d, '#f2f4ef');
  for (const x of [-51.4, 51.4]) {
    for (const z of [-3.66, 3.66]) k.beam(g, [x, 0, z], [x, 2.44, z], 0.14, '#ffffff');
    k.beam(g, [x, 2.44, -3.66], [x, 2.44, 3.66], 0.14, '#ffffff');
  }
  const side = 40.5;
  for (let n = 0; n < 13; n++) {
    k.box(g, 0, -1, side + n * 0.8, 96, 1.9 + n * 0.42, 0.8, '#b3b0a8');
    for (let j = 0; j < 8; j++) k.box(g, -42 + j * 12, 0.9 + n * 0.42, side + n * 0.8, 10.8, 0.42, 0.42, seats[(n + j) % 2]);
  }
  k.box(g, 0, -1, side + 10.9, 98, 9.2, 0.8, '#d9d6cd');
  for (let n = 0; n < 12; n++) k.box(g, -44 + n * 8, 0, side + 11.35, 3.4, 2.5, 0.1, n % 3 ? '#4c5a62' : seats[0]);
  k.box(g, 0, 6.6, side + 11.35, 98, 0.9, 0.1, seats[0]);
  k.poly(g, '#e7e9e7', [[-50, 9.3, side - 1], [50, 9.3, side - 1], [50, 8.2, side + 12], [-50, 8.2, side + 12]]);
  k.poly(g, '#8b9295', [[-50, 9.05, side - 1], [50, 9.05, side - 1], [50, 7.95, side + 12], [-50, 7.95, side + 12]]);
  k.box(g, 0, 8.8, side - 1, 100, 0.75, 0.2, seats[0]);
  for (let n = 0; n <= 8; n++) k.beam(g, [-48 + n * 12, 0, side + 10.2], [-48 + n * 12, 8.3, side + 10.2], 0.35, '#c4c8c8');
  for (const x of [-56, 56]) for (const z of [-38, 38]) {
    k.pillar(g, x, -1, z, 0.4, 28, '#a4abad', 0.22, 6);
    k.box(g, x, 26, z * 0.985, 3.4, 2.4, 0.4, '#e8ebe6');
  }
}
function bath(k: Shapes, f: Frame) {
  const o = PLOTS.bath.outline, wall = '#d6d3c8';
  block(k, f, o, -3, 9.4, wall);
  windows(k, f, o, { rows: [{ y: 0.6, h: 7.6 }], bay: 3, w: 2.8, tint: '#6fa0ae', other: '#93bcc6', only: [11, 13] });
  windows(k, f, o, { rows: [{ y: 1, h: 2 }, { y: 5, h: 1.8 }], bay: 5, w: 3.8, tint: '#5f7884', only: [3, 4, 5, 12] });
  belt(k, f, o, 8.9, 0.6, '#b98a55', 0.4);
  // A shallow round roof over the pools.
  const g = shift(f, 3.3, 0, -1.9, Math.atan2(65.8, 48.8)), wide = 24.5;
  for (let n = 0; n < 8; n++) {
    const p = (i: number) => [-wide * Math.cos((i * Math.PI) / 8), 9.4 + 3.4 * Math.sin((i * Math.PI) / 8)], [a, y] = p(n), [b, h] = p(n + 1);
    k.quad(n % 2 ? '#8d979b' : '#99a3a6', g(-34, y, a), g(42, y, a), g(42, h, b), g(-34, h, b));
    for (const x of [-33.8, 41.8]) k.face('#6fa0ae', 1, g(x, 9.4, 0), g(x, y, a), g(x, h, b));
  }
}
function magasinet(k: Shapes, f: Frame) {
  const o = PLOTS.magasinet.outline;
  block(k, f, o, -3, 13.4, '#2f373b', '#3b4448');
  windows(k, f, o, { rows: rows(0.4, 3.3, 4, 2.9), bay: 2, w: 1.88, tint: '#46626e', other: '#6d8c99' });
  const g = shift(f, 0, 13.4, 0, Math.atan2(27.8, -12));
  k.roof(g, 0, 0, 0, 44, 1.8, 9.6, '#3b4448', '#46626e');
}
function mall(outline: Outline, o: { wall: string; h: number; base: string; sign: string }) {
  return (k: Shapes, f: Frame) => {
    block(k, f, outline, -3, o.h, o.wall, '#8b908f');
    belt(k, f, outline, 0, 0.9, o.base, 0.08);
    belt(k, f, outline, o.h - 0.7, 0.8, o.sign, 0.2);
    windows(k, f, outline, { rows: [{ y: 1, h: 2.6 }], bay: 5, w: 4.3, tint: '#5a7480', other: '#89a5af', least: 9 });
    if (o.h > 7) windows(k, f, outline, { rows: [{ y: 5.2, h: 1.5 }], bay: 7.5, w: 5, tint: '#7d95a0', least: 15 });
  };
}
function centre(k: Shapes, f: Frame) {
  const o = PLOTS.cc.outline;
  mall(o, { wall: '#d3cfc5', h: 5.2, base: '#6d6a64', sign: '#a33c38' })(k, f);
  // The shops rise above the parking deck on three sides of it.
  const parts: ReadonlyArray<readonly [Outline, number, string]> = [
    [rect(-5, -30, 98, 38), 11.3, '#dcd8ce'], [rect(27, -35, 32, 25), 13.2, '#a65848'], [rect(-42, 27, 24, 38), 9.4, '#cdc8bd'], [rect(1, 43, 66, 14), 9.8, '#c2bcaf'],
  ];
  for (const [part, h, wall] of parts) {
    block(k, f, part, 5, h, wall);
    windows(k, f, part, { rows: [{ y: 6.3, h: 1.6 }], bay: 6, w: 4.4, tint: '#5a7480', other: '#89a5af' });
    belt(k, f, part, h - 0.5, 0.55, '#8d877c', 0.15);
  }
}
function gulskogen(k: Shapes, f: Frame) {
  const o = PLOTS.gulskogen.outline;
  mall(o, { wall: '#dbdad4', h: 8.8, base: '#66696a', sign: '#6f8f4a' })(k, f);
  for (const [x, z, w, d, h] of [[-60, 12, 26, 34, 13], [55, 33, 26, 22, 12.5], [80, 45, 34, 30, 11]]) block(k, f, rect(x, z, w, d, 0.226), 8.7, h, '#c4c3bc');
  block(k, f, rect(15, 25, 50, 12, 0.226), 8.7, 10.6, '#8fb4c0');
}
export const halls: readonly Landmark[] = [
  stand('Drammenshallen', PLOTS.hall, drammenshallen),
  { name: 'Marienlyst stadion', at: [-73, 551], base: 2.9, reach: 75, build: stadium },
  stand('Drammensbadet', PLOTS.bath, bath),
  stand('Magasinet', PLOTS.magasinet, magasinet),
  stand('CC Drammen', PLOTS.cc, centre),
  stand('Gulskogen senter', PLOTS.gulskogen, gulskogen),
];
