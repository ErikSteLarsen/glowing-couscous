import type { Landmark } from './drammen-landmark';
import type { Frame, Shapes } from './kit';
import { shift } from './riverside-parts';
import { PLOTS, type Outline, type Plot } from './drammen-new-outlines';
import { belt, block, inner, lettering, lid, panel, rect, rows, walls, windows } from './drammen-new-parts';

/** The paper mill at Grønland and the knowledge park built around it. */
const BRICK = '#c18a71', DARK = '#3a4044', GLASS = '#6fa3b5', PALE = '#e4e6e4', SLATE = '#6b7276';
export const reachOf = (outline: Outline) => Math.max(...outline.map(([x, z]) => Math.hypot(x, z))) + 3;
export const stand = (name: string, plot: Plot, build: Landmark['build'], also: readonly number[] = []): Landmark => ({ name, at: plot.at, base: plot.base, replaces: [plot.id, ...also], reach: reachOf(plot.outline), build });

/** Two slopes between the ends of a long hall: `a`-`b` and `d`-`c` are its eaves. */
function gable(k: Shapes, f: Frame, [a, b, c, d]: Outline, y: number, rise: number, roof: string, wall: string) {
  const mid = (p: Outline[number], q: Outline[number]) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const, m = mid(a, d), n = mid(b, c), up = y + rise;
  k.quad(roof, f(a[0], y, a[1]), f(b[0], y, b[1]), f(n[0], up, n[1]), f(m[0], up, m[1]));
  k.quad(roof, f(d[0], y, d[1]), f(c[0], y, c[1]), f(n[0], up, n[1]), f(m[0], up, m[1]));
  for (const [p, q, top] of [[a, d, m], [b, c, n]]) k.face(wall, 1, f(p[0], y - 0.05, p[1]), f(q[0], y - 0.05, q[1]), f(top[0], up - 0.05, top[1]));
}
function unionScene(k: Shapes, f: Frame) {
  const o = PLOTS.unionScene.outline;
  walls(k, f, o, -3, 11, BRICK);
  gable(k, f, [o[1], o[2], o[3], o[0]], 11, 4, SLATE, BRICK);
  belt(k, f, o, 5.6, 0.35, '#9d6751');
  belt(k, f, o, 10.6, 0.4, '#9d6751', 0.2);
  const floors = [{ y: 1.2, h: 3.4 }, { y: 6.6, h: 3 }];
  windows(k, f, o, { rows: floors, bay: 4.1, w: 2, tint: '#3f4f59', other: '#5c7683' });
  windows(k, f, o, { rows: [{ y: 4.75, h: 0.22 }, { y: 9.75, h: 0.22 }], bay: 4.1, w: 2.4, tint: '#d8b79f' });
  windows(k, f, o, { rows: floors, bay: 4.1, w: 0.1, tint: '#d9d5cb', out: 0.11 });
  for (const i of [0, 2]) lettering(k, f, o[i], o[i + 1], 11.4, 1, 'UNION SCENE', '#f4efe2');
}
function mill(k: Shapes, f: Frame) {
  const o = PLOTS.mill.outline, hall: Outline = [[-2.1, -15.3], [12, -5.6], [1.8, 16.8], [-14, 6]];
  block(k, f, o, -3, 10.5, BRICK, SLATE);
  gable(k, f, [hall[1], hall[2], hall[3], hall[0]], 10.5, 5.4, SLATE, BRICK);
  belt(k, f, o, 10.2, 0.4, '#9d6751', 0.16);
  windows(k, f, o, { rows: [{ y: 1, h: 2.8 }, { y: 5.6, h: 3 }], bay: 3.6, w: 1.6, tint: '#44545d' });
  // The big glass corner cut into the end towards the square.
  panel(k, f, o[7], o[8], 0.3, 11.7, { y: 0.8, h: 9.3 }, DARK, 0.14);
  for (let n = 0; n < 5; n++) for (let r = 0; r < 3; r++) panel(k, f, o[7], o[8], 0.5 + n * 2.2, 2.55 + n * 2.2, { y: 1 + r * 3, h: 2.8 }, (n + r) % 2 ? GLASS : '#82b3c2', 0.2);
}
function fyrhuset(k: Shapes, f: Frame) {
  const g = shift(f, 0, 0, 0, 0.545), low = rect(-0.6, 0.5, 13.5, 8.2), tower = rect(10.3, 1.4, 7.8, 9);
  walls(k, g, low, -3, 5.6, BRICK);
  gable(k, g, low, 5.6, 3.6, '#7a7f82', BRICK);
  for (const z of [-3.66, 4.66]) {
    k.box(g, -1, 0, z, 5.4, 5.2, 0.5, '#4d5a5f');
    for (let n = 0; n < 4; n++) k.box(g, -3 + n * 1.33, 0.2, z, 1.15, 4.7, 0.7, n % 2 ? GLASS : '#84b1bd');
  }
  for (const v of [-1, 1]) k.poly(g, '#8fc0d0', [[-2.5, 8, 0.5 + v * 1.4], [1.5, 8, 0.5 + v * 1.4], [1.5, 6.9, 0.5 + v * 2.7], [-2.5, 6.9, 0.5 + v * 2.7]]);
  // The boiler tower with its round gable and porthole windows.
  walls(k, g, tower, -3, 14, BRICK);
  const arc = (n: number): [number, number] => [1.4 - 4.5 * Math.cos((n * Math.PI) / 8), 14 + 2.4 * Math.sin((n * Math.PI) / 8)];
  for (let n = 0; n < 8; n++) {
    const [z, y] = arc(n), [w, h] = arc(n + 1);
    k.quad('#6e7376', g(6.2, y + 0.15, z), g(14.4, y + 0.15, z), g(14.4, h + 0.15, w), g(6.2, h + 0.15, w));
    for (const x of [6.4, 14.2]) k.face(BRICK, 1, g(x, 14, 1.4), g(x, y, z), g(x, h, w));
  }
  belt(k, g, tower, 13.6, 0.4, '#c79078', 0.14);
  windows(k, g, tower, { rows: [{ y: 0.3, h: 2.6 }, { y: 4.2, h: 1.7 }, { y: 7.4, h: 2.7 }], bay: 2.7, w: 1.4, tint: '#36454d' });
  for (const [x, out] of [[6.4, -0.1], [14.2, 0.1]]) for (const z of [-0.3, 3.1]) {
    const p = (n: number, r: number): [number, number, number] => [x + out, 12.2 + r * Math.sin((n * Math.PI) / 5), z + r * Math.cos((n * Math.PI) / 5)];
    k.poly(g, '#36454d', Array.from({ length: 10 }, (_, n) => p(n, 0.75)));
  }
  // The chimney with its iron bands.
  k.box(g, -10.4, -3, 0, 4, 9, 4, BRICK);
  k.box(g, -10.4, 6, 0, 4.4, 0.5, 4.4, '#c79078');
  k.pillar(g, -10.4, 6.5, 0, 1.55, 20.5, BRICK, 1.15, 12);
  for (let n = 0; n < 9; n++) k.pillar(g, -10.4, 7.6 + n * 2.1, 0, 1.6 - n * 0.04, 0.16, '#6d4c40', 1.6 - n * 0.04, 12);
  k.pillar(g, -10.4, 26.6, 0, 1.4, 0.5, '#8f5f4d', 1.4, 12);
  for (const [x, z, h] of [[-24.5, -0.3, 11.8], [-21, -6.3, 9.2]]) {
    k.pillar(f, x, -3, z, 3, h + 3, BRICK, 3, 14);
    k.pillar(f, x, h - 0.4, z, 3.2, 0.45, '#c79078', 3.2, 14);
  }
}
/** Glass fronts with dark floors between them, storey by storey. */
function curtain(k: Shapes, f: Frame, o: Outline, floors: number, storey: number, tint = GLASS, other = '#8fbccb', wall = DARK) {
  block(k, f, o, -3, floors * storey + 1, wall);
  windows(k, f, o, { rows: rows(0.7, storey, floors, storey * 0.76), bay: 2.9, w: 2.72, tint, other });
}
function papir1(k: Shapes, f: Frame) {
  const o = PLOTS.papir1.outline;
  curtain(k, f, o, 6, 3.6);
  block(k, f, inner(o, 0.8), 22, 25.6, DARK);
  windows(k, f, inner(o, 0.8), { rows: [{ y: 22.8, h: 2.2 }], bay: 3.4, w: 3.1, tint: GLASS });
  // White panels stand among the glass on the side towards the mill.
  const n = o.length - 2;
  for (let i = 0; i < 22; i++) if ((i * 7) % 5 < 2) panel(k, f, o[n], o[n + 1], 2 + i * 3.4, 5 + i * 3.4, { y: 4.3 + 3.6 * ((i * 3) % 5), h: 2.75 }, PALE, 0.13);
}
function papir2(k: Shapes, f: Frame) {
  const o = PLOTS.papir2.outline;
  block(k, f, o, -3, 26.2, '#4b5156');
  belt(k, f, o, 0, 3.6, '#a7bcc4', 0.09);
  windows(k, f, o, { rows: rows(4.6, 3.5, 6, 1.9), bay: 2.6, w: 0.95, tint: '#9db9c4', other: '#c5d6da', stagger: 0.7, only: [0, 2, 4, 6, 8] });
  // The narrow front to the square is all glass, with yellow wooden balconies in its corner.
  const from = o[1], to = o[2];
  for (let n = 0; n < 7; n++) for (let j = 0; j < 5; j++) panel(k, f, from, to, 1 + j * 3.4, 4.2 + j * 3.4, { y: 0.8 + n * 3.6, h: 2.8 }, (n + j) % 3 ? '#7fa9b8' : '#a3c3cd', 0.14);
  const g = shift(f, to[0], 0, to[1], Math.atan2(to[1] - from[1], to[0] - from[0]));
  for (let n = 0; n < 4; n++) {
    k.box(g, -2, 7.6 + n * 3.6, -0.7, 3.4, 0.25, 1.7, '#caa15f');
    k.box(g, -2, 7.8 + n * 3.6, -1.5, 3.4, 1.05, 0.12, '#dcae62');
    for (const x of [-3.65, -0.35]) k.box(g, x, 7.8 + n * 3.6, -0.75, 0.12, 1.05, 1.5, '#dcae62');
  }
  block(k, f, inner([o[0], o[1], o[2], o[3], o[8]], 0.7), 26.2, 29.6, DARK);
}
function papir3(k: Shapes, f: Frame) {
  const o = PLOTS.papir3.outline, h = 25.4, from = o[2], to = o[3], long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  // Its glass front to the square leans back, five metres over the height of the house.
  const inward = [-(to[1] - from[1]) / long, (to[0] - from[0]) / long], top = o.map(([x, z], i) => (i === 2 || i === 3 ? [x + inward[0] * 5, z + inward[1] * 5] as const : [x, z] as const));
  o.forEach((a, i) => {
    const j = (i + 1) % o.length;
    k.quad(DARK, f(a[0], -3, a[1]), f(o[j][0], -3, o[j][1]), f(top[j][0], h, top[j][1]), f(top[i][0], h, top[i][1]));
  });
  lid(k, f, top, h, SLATE);
  const at = (s: number, y: number, out = 0.1) => f(from[0] + ((to[0] - from[0]) * s) / long + inward[0] * ((y / h) * 5 - out), y, from[1] + ((to[1] - from[1]) * s) / long + inward[1] * ((y / h) * 5 - out));
  for (let i = 0; i < 12; i++) for (let n = 0; n < 7; n++) {
    const a = 0.6 + (i * (long - 1.2)) / 12, b = a + (long - 1.2) / 12 - 0.16, y = 0.6 + n * 3.5;
    k.quad((i + n * 2) % 5 ? '#4f86a8' : '#7fb0cb', at(a, y), at(b, y), at(b, y + 3.3), at(a, y + 3.3));
  }
  windows(k, f, o, { rows: rows(0.8, 3.55, 7, 2.3), bay: 3, w: 2.6, only: [0, 4, 5, 6], tint: GLASS, other: '#8fbccb' });
  for (const row of rows(0.8, 3.55, 7, 1.9)) for (let n = 0; n < 14; n++) panel(k, f, o[1], o[2], 1 + n * 3.2, 2.4 + n * 3.2, row, '#7497a5');
}
function portalen(k: Shapes, f: Frame) {
  const o = PLOTS.portalen.outline;
  block(k, f, o, -3, 26.2, '#d5d2c9');
  belt(k, f, o, 0, 3.8, '#51606a', 0.07);
  windows(k, f, o, { rows: rows(4.7, 3.55, 6, 2.1), bay: 2.7, w: 1.9, tint: '#5a7886', other: '#7d9cab' });
  belt(k, f, o, 25.5, 0.8, '#b9b6ad', 0.2);
  block(k, f, inner(o, 0.7), 26.2, 28.6, '#7a7f82');
}
function energi(k: Shapes, f: Frame) {
  const o = PLOTS.energi.outline;
  block(k, f, o, -3, 26.2, '#2f6656');
  windows(k, f, o, { rows: rows(3.9, 3.6, 6, 1.5), bay: 1.9, w: 1.82, tint: '#3d7f69', other: '#58a287', least: 2 });
  windows(k, f, o, { rows: [{ y: 0.4, h: 3 }, ...rows(5.6, 3.6, 6, 1.75)], bay: 3.8, w: 3.5, tint: '#53707c', other: '#7798a4', least: 2 });
  belt(k, f, o, 25.8, 0.5, '#255043', 0.15);
  block(k, f, inner(o, 0.7), 26.2, 28.4, SLATE);
}
function hotel(k: Shapes, f: Frame) {
  const o = PLOTS.unionHotel.outline;
  block(k, f, o, -3, 25.2, '#eceeec');
  belt(k, f, o, 0, 3.8, '#4a5a63', 0.07);
  windows(k, f, o, { rows: rows(4.8, 3.05, 7, 1.75), bay: 3.1, w: 1.6, tint: '#5d7683', other: '#8aa3ae' });
  belt(k, f, o, 24.8, 0.5, '#c9cdcc', 0.15);
}
export const unionQuarter: readonly Landmark[] = [
  stand('Union Scene', PLOTS.unionScene, unionScene, [316930024]),
  stand('Papirbredden mill', PLOTS.mill, mill),
  { ...stand('Fyrhuset', PLOTS.fyrhuset, fyrhuset, [196385520, 196385521]), reach: 30 },
  stand('Papirbredden 1', PLOTS.papir1, papir1),
  stand('Papirbredden 2', PLOTS.papir2, papir2),
  stand('Papirbredden 3', PLOTS.papir3, papir3),
  stand('Portalen', PLOTS.portalen, portalen, [135094620]),
  stand('Energibygget', PLOTS.energi, energi),
  stand('Union Brygge hotel', PLOTS.unionHotel, hotel),
];
