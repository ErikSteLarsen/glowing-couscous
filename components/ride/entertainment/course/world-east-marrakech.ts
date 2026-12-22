import type { Frame, Kit } from './kit';
import type { Sight } from './land';
import {
  archPanel, bench, beside, cue, endWall, panel, passerby, paving, pick, planter, plant, roadWall, shift, stand, type Wall,
} from './world-east-parts';

const CLAY = ['#cf8158', '#c27350', '#d9936a', '#b96a4d'], SANDSTONE = '#d29a68', DEEP = '#8f4c3a', TEAL = '#2f8a86', GREEN = '#3f7f5f';
const PATH = ['#cd9770', '#c8906a'] as const;
const FRUIT = ['#e8862f', '#f0a53c'];

/** A date palm with a skirt of old leaves and drooping fronds. */
function palm(k: Kit, f: Frame, h: number) {
  const lean = (k.random() - 0.5) * 1.6, phase = k.random() * 6;
  for (let i = 0; i < 7; i++) k.pillar(f, lean * (i / 7) ** 2, -0.5 + (i * h) / 7, 0, 0.28 - i * 0.012, h / 7 + 0.05, i % 2 ? '#8b6547' : '#7a583f', 0.32 - i * 0.012, 7, i === 6);
  k.ball(f, lean, h - 0.7, 0, 0.55, '#a87b4c', 0.8, 7, 4);
  for (let i = 0; i < 15; i++) {
    const angle = phase + i * 2.4, [c, s] = [Math.cos(angle), Math.sin(angle)], rise = 0.4 + (i % 3) * 0.75, reach = 3.4 - (i % 3) * 0.35;
    const spine = [0, 0.4, 0.75, 1].map((t) => ({ r: reach * t, y: h - 0.4 + rise * 2.1 * t - (rise + 2.1) * t * t, wide: [0.16, 0.5, 0.36, 0.03][Math.round(t * 3)] }));
    for (let n = 1; n < spine.length; n++) {
      const [a, b] = [spine[n - 1], spine[n]];
      for (const side of [-1, 1]) {
        const edge = (p: typeof a) => f(lean + c * p.r - s * side * p.wide, p.y - p.wide * 0.45, s * p.r + c * side * p.wide);
        k.quad(pick(k, ['#5f7f45', '#6f8d4b', '#51713f']), f(lean + c * a.r, a.y, s * a.r), f(lean + c * b.r, b.y, s * b.r), edge(b), edge(a), side > 0 ? 1.05 : 0.9);
      }
    }
  }
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) k.ball(f, lean + side * 0.5, h - 1 - i * 0.2, 0.2 * i, 0.2, '#c77a35', 0.22, 5, 3);
}
function orangeTree(k: Kit, f: Frame, h = 4) {
  k.pillar(f, 0, -0.4, 0, 0.14, h * 0.5, '#6d4a36', 0.11, 6);
  const leaf = pick(k, ['#4f7340', '#5c8047', '#466a3d']), r = h * 0.33;
  k.ball(f, 0, h * 0.68, 0, r, leaf, r * 0.95, 9, 6);
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4, y = -0.6 + (i / 11) * 1.2, wide = Math.sqrt(1 - y * y);
    k.ball(f, Math.cos(angle) * wide * r, h * 0.68 + y * r * 0.93, Math.sin(angle) * wide * r, 0.12, FRUIT[i % 2], 0.12, 4, 2);
  }
}
/** Flowering shrubs and agaves in the beds beside the path. */
function gardenBed(k: Kit, from: number, to: number, x: number) {
  for (let d = from; d < to; d += 2.6) {
    const f = stand(k, d + k.random(), x + (k.random() - 0.5) * 1.8), size = 0.5 + k.random() * 0.45;
    if (k.random() < 0.35) {
      for (let i = 0; i < 9; i++) {
        const [c, s] = [Math.cos(i * 0.7), Math.sin(i * 0.7)];
        k.poly(f, i % 2 ? '#7f9f86' : '#93b092', [[-s * 0.16, 0, c * 0.16], [s * 0.16, 0, -c * 0.16], [c * size, size * (0.8 + (i % 3) * 0.25), s * size]]);
      }
      continue;
    }
    k.ball(f, 0, size * 0.5, 0, size, pick(k, ['#5a7a45', '#6b8a4d', '#4d6c42']), size * 0.7, 7, 4);
    const bloom = pick(k, ['#d2517a', '#e8736a', '#f0c25c', '#f4e6d0']);
    for (let i = 0; i < 7; i++) k.ball(f, Math.cos(i * 2.4) * size * 0.75, size * (0.75 + 0.35 * k.random()), Math.sin(i * 2.4) * size * 0.75, 0.13, bloom, 0.11, 4, 2);
  }
}
/** Crenellated walls of rammed earth that follow the road. */
function rampart(k: Kit, o: { from: number; to: number; x: number; h?: number; towers?: number }) {
  const { from, to, x, h = 6, towers = 24 } = o, step = 3;
  let n = 0;
  for (let d = from; d < to - 0.1; d += step, n++) {
    const f = stand(k, d + step / 2, x), front = roadWall(f, 0);
    k.box(f, 0.7, -3, 0, 1.4, 3 + h, step + 0.12, CLAY[n % 2]);
    panel(k, front, 0, 0, step, 1, DEEP, 0.04, 1.1);
    for (const u of [-0.75, 0.75]) {
      k.box(f, 0.7, h, u, 1.4, 0.85, 0.85, CLAY[n % 2], 1.05);
      k.roof(f, 0.7, h + 0.85, u, 0.85, 0.35, 1.4, CLAY[2], CLAY[2], 'x');
      for (const y of [2, 3.6]) panel(k, front, u, y, 0.16, 0.16, DEEP, 0.05);
    }
    if (n % (towers / step) !== 1) continue;
    k.box(f, 0.4, -3, 0, 3.4, 5 + h, 3.6, CLAY[2]);
    for (const u of [-1.4, 0, 1.4]) for (const v of [-1.2, 1.2]) k.box(f, 0.4 + v, h + 2, u, 0.8, 0.9, 0.75, CLAY[2], 1.05);
    for (const u of [-0.7, 0.7]) archPanel(k, roadWall(f, -1.3), u, h * 0.55, 0.4, 1.3, DEEP, 0.05);
  }
}
type Riad = { width: number; floors: number; tint: string; door?: string; screen?: boolean; canopy?: string };
/** A flat-roofed clay house with few windows, a horseshoe door and a stepped parapet. */
function riad(k: Kit, f: Frame, { width, floors, tint, door = TEAL, screen, canopy }: Riad) {
  const depth = 9, h = floors * 3.3, front = roadWall(f, 0), end = endWall(f, width / 2, depth / 2);
  k.box(f, depth / 2, -3, 0, depth, 3 + h, width, tint);
  k.box(f, depth / 2, h, 0, depth + 0.4, 0.22, width + 0.3, SANDSTONE);
  for (let z = -width / 2 + 0.5; z < width / 2; z += 1.15) {
    k.box(f, 0.15, h + 0.2, z, 0.4, 0.75, 0.72, tint, 1.05);
    k.box(f, 0.15, h + 0.95, z, 0.4, 0.3, 0.36, tint, 1.05);
  }
  for (let x = 1; x < depth; x += 1.3) k.box(f, x, h + 0.2, width / 2 - 0.2, 0.8, 0.75, 0.4, tint, 1.02);
  const u = (k.random() - 0.5) * width * 0.35;
  panel(k, front, u, 0, 2.5, 3.1, SANDSTONE, 0.05);
  archPanel(k, front, u, 0, 1.75, 2.75, DEEP, 0.09, true);
  archPanel(k, front, u, 0, 1.3, 2.4, door, 0.13, true);
  for (let i = 0; i < 3; i++) panel(k, front, u, 0.4 + i * 0.6, 1.2, 0.07, '#d9a94f', 0.16);
  const opening = (wall: Wall, z: number, y: number) => {
    archPanel(k, wall, z, y - 0.15, 1.15, 1.9, SANDSTONE, 0.05, true);
    const draw = () => archPanel(k, wall, z, y, 0.8, 1.55, k.random() < 0.5 ? '#ffb75c' : '#f49d4b', 0.09, true);
    if (k.random() < 0.4) k.glow(draw);
    else archPanel(k, wall, z, y, 0.8, 1.55, '#5c3a35', 0.09, true);
    for (const v of [-0.2, 0, 0.2]) panel(k, wall, z + v, y, 0.05, 1.2, '#6d4634', 0.13);
    panel(k, wall, z, y + 0.5, 0.8, 0.05, '#6d4634', 0.13);
  };
  for (let floor = 1; floor < floors; floor++) {
    const bays = Math.max(2, Math.floor(width / 3));
    for (let i = 0; i < bays; i++) opening(front, ((i + 0.5) / bays - 0.5) * width * 0.9, floor * 3.3 + 0.75);
    for (const z of [-2.2, 2]) opening(end, z, floor * 3.3 + 0.75);
  }
  opening(front, u > 0 ? -width * 0.32 : width * 0.32, 0.9);
  for (let i = 0; i < Math.floor(width / 0.8); i++) k.beam(f, [0, h - 0.55, -width / 2 + 0.5 + i * 0.8], [-0.4, h - 0.55, -width / 2 + 0.5 + i * 0.8], 0.14, '#6d4634');
  if (screen) {
    k.box(f, -0.5, 3.5, -u, 1, 2.3, 2.2, '#7d4f36');
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) panel(k, roadWall(f, -1, -u), -0.85 + i * 0.34, 3.75 + j * 0.38, 0.2, 0.24, (i + j) % 2 ? '#e0a566' : '#c08048', 0.04);
    k.box(f, -0.5, 5.8, -u, 1.25, 0.16, 2.5, '#5f3b2a');
  }
  if (canopy) k.poly(f, canopy, [[-2.4, 2.5, -width * 0.42], [-2.4, 2.5, width * 0.42], [-0.05, 3.25, width * 0.42], [-0.05, 3.25, -width * 0.42]]);
}
function medinaRow(k: Kit, from: number, to: number, x: number) {
  for (let d = from, i = 0; d < to - 3; i++) {
    const width = Math.min(6.5 + k.random() * 4.5, to - d);
    riad(k, stand(k, d + width / 2, x), { width: width + 0.1, floors: 2 + Number(k.random() < 0.4), tint: CLAY[i % 4], door: [TEAL, '#7a4a33', GREEN, '#39658a'][i % 4], screen: i % 3 === 1, canopy: i % 3 === 2 ? pick(k, ['#e9d3a5', '#b5523f', '#46807c']) : undefined });
    d += width;
  }
}
/** The verges that run through the whole town: paths, beds, palms and people. */
function gardens(k: Kit, o: { palms?: number; oranges?: boolean; people?: number; from?: number; to?: number } = {}) {
  const { palms = 6, oranges = true, people = 5, from = -50, to = 50 } = o;
  for (const side of [-1, 1] as const) paving(k, { from, to, far: 7.6, side, tints: PATH, edge: '#d8ad84', drop: 1.5 });
  gardenBed(k, from + 1, to, 9.6);
  gardenBed(k, from + 1, to, -9.4);
  if (oranges) for (let d = from + 4; d < to; d += 8) for (const row of [13, 19.5]) orangeTree(k, stand(k, d + (row > 15 ? 4 : 0), row + k.random()), 3.7 + k.random() * 0.8);
  for (let i = 0; i < palms; i++) palm(k, stand(k, from + ((i + 0.5) * (to - from)) / palms, 24 + k.random() * 16), 8 + k.random() * 5);
  for (let i = 0; i < people; i++) passerby(k, beside(k, from + 4 + k.random() * (to - from - 8), (k.random() < 0.5 ? -1 : 1) * (5.8 + k.random() * 1.2), k.random() * 6, 0.1), pick(k, ['#e7d6b8', '#39658a', '#b5523f', '#46705c', '#d9a94f']));
}

/** Blind arches, carved nets and tiles on one face of the minaret. */
function minaretFace(k: Kit, wall: Wall, variant: number) {
  const w = 9;
  panel(k, wall, 0, 0, w * 0.92, 0.8, '#b98055', 0.08);
  const opening = (u: number, y: number, wide: number, h: number) => {
    archPanel(k, wall, u, y - 0.2, wide + 0.7, h + 0.75, '#e0b27e', 0.06, true);
    archPanel(k, wall, u, y, wide, h, '#a4694a', 0.1, true);
    archPanel(k, wall, u, y, wide * 0.55, h * 0.78, '#4a2f30', 0.14, true);
  };
  panel(k, wall, 0, 6.2, w * 0.8, 5, '#c58a5c', 0.04);
  for (const u of variant ? [-1.7, 1.7] : [0]) opening(u, 6.8, variant ? 1.7 : 2.6, 3.4);
  panel(k, wall, 0, 13.6, w * 0.8, 5.4, '#c58a5c', 0.04);
  for (const u of variant ? [0] : [-1.9, 1.9]) opening(u, 14.2, variant ? 3 : 1.7, 3.8);
  panel(k, wall, 0, 21, w * 0.8, 5.4, '#c58a5c', 0.04);
  for (const u of [-2.2, 0, 2.2]) opening(u, 21.6, 1.25, 3.7);
  // The net of interlaced arches near the top.
  panel(k, wall, 0, 28, w * 0.86, 5.6, '#b97b52', 0.05);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 7 - (row % 2); i++) {
    const u = (i - (6 - (row % 2)) / 2) * 1.08, y = 28.3 + row * 1.25;
    archPanel(k, wall, u, y, 0.95, 1.45, '#e3b684', 0.09 + row * 0.01, true);
    archPanel(k, wall, u, y, 0.58, 1.05, '#9d6547', 0.13 + row * 0.01, true);
  }
  panel(k, wall, 0, 34.2, w * 0.97, 1.9, '#e9d8b0', 0.07);
  panel(k, wall, 0, 34.4, w * 0.97, 1.5, '#2b8f93', 0.1);
  for (let i = 0; i < 10; i++) {
    const u = -w * 0.44 + i * 0.88;
    k.quad(i % 2 ? '#f0dcaa' : '#57b9b4', wall(u - 0.34, 35.15, 0.14), wall(u, 34.6, 0.14), wall(u + 0.34, 35.15, 0.14), wall(u, 35.7, 0.14));
  }
}
function koutoubia(k: Kit) {
  const f = shift(stand(k, 0, -27, -0.4), 0, 0, 0, 0, 0.62), stone = '#d8a06e', w = 9, h = 37;
  k.box(f, 0, -4, 0, w, h + 4, w, stone);
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.box(f, u * (w / 2 - 0.35), 0, v * (w / 2 - 0.35), 0.85, h, 0.85, '#e0ab7a');
  minaretFace(k, roadWall(f, -w / 2), 0);
  minaretFace(k, endWall(f, w / 2), 1);
  minaretFace(k, (u, y, out = 0) => f(w / 2 + out, y, u), 1);
  minaretFace(k, (u, y, out = 0) => f(u, y, -w / 2 - out), 0);
  k.box(f, 0, h, 0, w + 0.5, 0.35, w + 0.5, '#e7bd8c');
  for (let i = 0; i < 6; i++) for (const [x, z] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const u = -w / 2 + 0.75 + i * 1.5;
    const [px, pz] = [x ? x * (w / 2 - 0.2) : u, z ? z * (w / 2 - 0.2) : u];
    k.box(f, px, h + 0.35, pz, x ? 0.5 : 0.95, 0.75, z ? 0.5 : 0.95, stone, 1.04);
    k.box(f, px, h + 1.1, pz, x ? 0.5 : 0.5, 0.45, 0.5, stone, 1.04);
  }
  // The lantern, its ribbed dome and the gilded balls.
  k.box(f, 0, h, 0, 4.6, 8.4, 4.6, stone);
  for (const wall of [roadWall(f, -2.3), endWall(f, 2.3)]) {
    archPanel(k, wall, 0, h + 1.8, 2.5, 4.3, '#e7bd8c', 0.06, true);
    archPanel(k, wall, 0, h + 1.8, 1.7, 3.5, '#4a2f30', 0.1, true);
    panel(k, wall, 0, h + 6.7, 4.4, 1, '#2b8f93', 0.07);
  }
  k.box(f, 0, h + 8.4, 0, 5, 0.3, 5, '#e7bd8c');
  for (const u of [-1.9, 0, 1.9]) for (const v of [-1.9, 0, 1.9]) if (u || v) k.box(f, u, h + 8.7, v, 0.7, 0.7, 0.7, stone);
  k.ball(f, 0, h + 9.4, 0, 1.9, '#e3b17e', 2, 12, 6);
  k.pillar(f, 0, h + 11, 0, 0.09, 5, '#c98f2f', 0.05, 5);
  for (const [y, r] of [[11.9, 0.75], [13.2, 0.55], [14.2, 0.36]]) k.ball(f, 0, h + y, 0, r, '#f0bd52', r, 9, 6);
  // The low prayer hall with its rows of green tiled roofs.
  for (let i = 0; i < 4; i++) {
    const z = -12 - i * 7;
    k.box(f, 3, -4, z, 22, 10, 7, i % 2 ? '#c98a5e' : '#d29566');
    k.roof(f, 3, 6, z, 22, 2.3, 7, '#4d8060', '#d29566', 'x');
    for (let u = -7; u < 13; u += 3.6) archPanel(k, endWall(f, z + 3.5), u, 0, 2.2, 4, DEEP, 0.08, true);
    archPanel(k, roadWall(f, -8), z, 0, 2.6, 4.4, '#e7bd8c', 0.05, true);
    archPanel(k, roadWall(f, -8), z, 0, 2, 3.8, DEEP, 0.09, true);
  }
}
function pavilion(k: Kit, f: Frame) {
  k.box(f, 0, -1, 0, 7, 1.3, 9.4, '#e0b88c');
  for (const x of [-2.6, 2.6]) for (const z of [-3.8, -1.3, 1.3, 3.8]) k.box(f, x, 0.3, z, 0.55, 3.5, 0.55, '#e8c79c');
  for (const x of [-2.6, 2.6]) for (const z of [-2.55, 0, 2.55]) for (let i = 0; i < 6; i++) {
    const point = (n: number) => [z + Math.cos((n * Math.PI) / 6) * 0.98, 2.75 + Math.sin((n * Math.PI) / 6) * 0.9] as const;
    const [[a, ay], [b, by]] = [point(i), point(i + 1)];
    k.quad('#d9a877', f(x, ay, a), f(x, by, b), f(x, 3.9, b), f(x, 3.9, a));
  }
  k.box(f, 0, 3.8, 0, 6.6, 0.5, 9, '#e8c79c');
  k.box(f, 0, 4.3, 0, 7.4, 0.2, 9.8, TEAL);
  const corners = [[-3.8, -5], [-3.8, 5], [3.8, 5], [3.8, -5]];
  for (const [i, [x, z]] of corners.entries()) {
    const [u, v] = corners[(i + 1) % 4], top = (w: number) => Math.sign(w) * 1.6;
    k.poly(f, GREEN, [[x, 4.5, z], [u, 4.5, v], [0, 6.7, top(v)], [0, 6.7, top(z)]], i % 2 ? 0.92 : 1.05);
  }
  for (const z of [-1.6, 1.6]) k.ball(f, 0, 6.9, z, 0.25, '#e8b752', 0.35, 6, 4);
}
function fruitCart(k: Kit, f: Frame) {
  k.box(f, 0, 0.75, 0, 1.9, 0.16, 5, '#8b5a3c');
  for (const x of [-1.05, 1.05]) for (const z of [-1.5, 1.5]) for (let i = 0; i < 10; i++) {
    const rim = (n: number) => [x, 0.55 + 0.6 * Math.sin((n * Math.PI) / 5), z + 0.6 * Math.cos((n * Math.PI) / 5)] as const;
    k.beam(f, rim(i), rim(i + 1), 0.1, '#5f3b2a');
    if (i % 2) k.beam(f, rim(i), [x, 0.55, z], 0.06, '#a06c46');
  }
  for (let tray = 0; tray < 4; tray++) for (let i = 0; i < 12; i++) k.ball(f, -0.65 + (i % 4) * 0.38, 1.05 + Math.floor(i / 4) * 0.13, -1.9 + tray * 1.2 + (Math.floor(i / 4) - 1) * 0.33, 0.19, tray % 3 ? FRUIT[i % 2] : '#d8c04a', 0.18, 6, 3);
  for (const x of [-0.9, 0.9]) for (const z of [-2.4, 2.4]) k.beam(f, [x, 0.8, z], [x, 2.8, z], 0.09, '#5f3b2a');
  k.poly(f, '#efdcb4', [[-1.6, 2.7, -2.9], [-1.6, 2.7, 2.9], [0, 3.3, 2.9], [0, 3.3, -2.9]]);
  k.poly(f, '#dfc593', [[1.6, 2.7, -2.9], [1.6, 2.7, 2.9], [0, 3.3, 2.9], [0, 3.3, -2.9]]);
  passerby(k, shift(f, 1.8, 0, 0.6), '#46705c');
}
function wallFountain(k: Kit, f: Frame) {
  const front = roadWall(f, 0);
  k.box(f, 0.6, -2, 0, 1.2, 6.4, 6.4, SANDSTONE);
  k.box(f, 0.6, 4.4, 0, 1.7, 0.25, 7, '#e8c79c');
  k.poly(f, GREEN, [[-0.6, 4.65, -3.6], [-0.6, 4.65, 3.6], [0.9, 5.5, 3.4], [0.9, 5.5, -3.4]]);
  panel(k, front, 0, 0.6, 4.6, 3.6, '#e9d8b0', 0.04);
  for (let i = 0; i < 9; i++) for (const y of [0.75, 3.75]) {
    const u = -2 + i * 0.5;
    k.quad(i % 2 ? TEAL : '#39658a', front(u - 0.22, y + 0.15, 0.08), front(u, y - 0.07, 0.08), front(u + 0.22, y + 0.15, 0.08), front(u, y + 0.37, 0.08));
  }
  archPanel(k, front, 0, 0.6, 3, 3, TEAL, 0.09, true);
  archPanel(k, front, 0, 0.6, 2.4, 2.6, '#1f5f66', 0.13, true);
  k.box(f, -0.8, -0.5, 0, 1.5, 1.2, 4.6, '#d9b083');
  k.box(f, -0.8, 0.7, 0, 1.1, 0.03, 4.1, '#7cc4c4');
  k.beam(f, [-0.1, 1.7, 0], [-0.6, 1.6, 0], 0.1, '#c98f2f');
  k.beam(f, [-0.6, 1.6, 0], [-0.7, 0.72, 0], 0.07, '#c9ecea');
}
function pottery(k: Kit, f: Frame) {
  for (let i = 0; i < 16; i++) {
    const x = -2.2 - (i % 3) * 0.95, z = -4.4 + i * 0.58, size = 0.55 + (i % 4) * 0.16, tint = pick(k, ['#b8643f', '#cf8158', '#3f7f8a', '#e0b06a', '#8f4c3a']);
    k.pillar(f, x, -0.1, z, 0.22 * size, 0.8 * size, tint, 0.48 * size, 8, false);
    k.pillar(f, x, -0.1 + 0.8 * size, z, 0.48 * size, 0.5 * size, tint, 0.24 * size, 8, false);
    k.pillar(f, x, -0.1 + 1.3 * size, z, 0.24 * size, 0.16 * size, '#5c3a35', 0.32 * size, 8);
  }
}
function lanternStall(k: Kit, f: Frame) {
  for (const x of [-1.8, 1.8]) for (const z of [-3.4, 3.4]) k.beam(f, [x, -0.5, z], [x, 3, z], 0.11, '#5f3b2a');
  k.poly(f, '#a8473a', [[-2.5, 2.75, -3.8], [-2.5, 2.75, 3.8], [0, 3.7, 3.8], [0, 3.7, -3.8]]);
  k.poly(f, '#8f3d34', [[2.5, 2.75, -3.8], [2.5, 2.75, 3.8], [0, 3.7, 3.8], [0, 3.7, -3.8]]);
  k.box(f, 0.4, -0.3, 0, 1.4, 1.2, 6, '#7a4a33');
  for (let i = 0; i < 9; i++) {
    const z = -3 + i * 0.75, y = 1.75 + 0.35 * Math.sin(i * 2.1), r = 0.2 + (i % 3) * 0.06, x = -1.5 + (i % 2) * 0.7;
    k.beam(f, [x, 2.95, z], [x, y + r, z], 0.03, '#3a2f2c');
    k.ball(f, x, y, z, r, ['#b98a3e', '#8d6a4a', '#c79c50'][i % 3], r * 1.25, 8, 5);
    k.glow(() => { for (let n = 0; n < 8; n++) k.ball(f, x + Math.cos(n * 0.785) * r * 0.93, y, z + Math.sin(n * 0.785) * r * 0.93, 0.07, i % 2 ? '#ffd27a' : '#ffb04f', 0.1, 4, 2); });
  }
  passerby(k, shift(f, 1.5, 0, 1), '#39658a');
}

export const marrakech: Sight[] = [
  { name: 'Garden pavilion', at: 7250, build(k) {
    gardens(k, { from: -72, palms: 6, oranges: false });
    pavilion(k, stand(k, 10, 17));
    for (const [d, x] of [[-4, 13], [24, 13], [32, 18], [40, 13], [47, 19]]) orangeTree(k, stand(k, d, x));
    rampart(k, { from: -58, to: 50, x: -16, h: 5 });
    for (const d of [4, 22, 38]) palm(k, stand(k, d, -13), 8 + k.random() * 3);
  } },
  { name: 'City ramparts', at: 7350, build(k) {
    gardens(k, { palms: 7 });
    rampart(k, { from: -50, to: 50, x: -15.5, h: 7 });
    for (let d = -40; d < 50; d += 18) palm(k, stand(k, d, -12), 7 + k.random() * 4);
  } },
  { name: 'Fruit cart', at: 7450, build(k) {
    gardens(k, { palms: 6, people: 8 });
    fruitCart(k, beside(k, 10, 10.6, 0, 0.1));
    rampart(k, { from: -50, to: 1, x: -15.5, h: 7 });
    medinaRow(k, 1, 50, -14);
  } },
  { name: 'Wall fountain', at: 7550, build(k) {
    gardens(k, { palms: 6, people: 7 });
    medinaRow(k, -50, 4, -14);
    wallFountain(k, stand(k, 10, -13));
    rampart(k, { from: 15, to: 48, x: -21, h: 4.5 });
    gardenBed(k, 15, 50, -12.5);
    gardenBed(k, 15, 50, -17);
    for (const d of [18, 27, 36, 45]) palm(k, stand(k, d, -15), 9 + k.random() * 3);
    bench(k, beside(k, 24, -8.6, Math.PI, 0.1), '#8b5a3c');
  } },
  { name: 'Koutoubia', at: 7665, clear: [[-40, 60, -60, -12]], build: koutoubia },
  { name: 'Koutoubia gardens', at: 7650, build(k) {
    gardens(k, { palms: 8, people: 10 });
    for (const [d, x] of [[-44, -14], [-34, -19], [-24, -13.5], [-12, -16], [40, -13], [47, -17]]) palm(k, stand(k, d, x), 8 + k.random() * 4);
    for (let d = -42; d < 48; d += 6) orangeTree(k, stand(k, d, -12 - (Math.abs(d) % 4)), 3.2);
    gardenBed(k, -50, -14, -15);
    gardenBed(k, -50, -14, -20);
    gardenBed(k, 38, 50, -15);
    for (let d = -46; d < 48; d += 4) planter(k, beside(k, d, -7, 0, 0.1), '#c0714a', ['#5a7a45', '#d2517a', '#6b8a4d'], 0.55);
  } },
  { name: 'Hedge walk', at: 7750, build(k) {
    gardens(k, { palms: 6, oranges: false });
    for (const x of [12, 15, 19, 22]) for (let d = -30; d < 40; d += 1.5) k.box(stand(k, d, x), 0, -0.5, 0, 1, 1.5, 2, d % 3 ? '#557a48' : '#5f8650');
    for (const d of [-20, -4, 12, 28]) {
      const f = stand(k, d, 17);
      k.box(f, 0, -0.3, 0, 0.5, 0.9, 0.5, '#d9b083');
      k.glow(() => k.box(f, 0, 0.6, 0, 0.36, 0.45, 0.36, '#ffc062'));
      k.roof(f, 0, 1.05, 0, 0.6, 0.35, 0.6, DEEP, DEEP);
    }
    medinaRow(k, -34, 50, -14);
  } },
  { name: 'Pottery workshop', at: 7850, build(k) {
    gardens(k, { palms: 6, people: 8 });
    medinaRow(k, -50, 50, -14);
    pottery(k, stand(k, 8, -9));
  } },
  { name: 'Courtyard house', at: 7950, build(k) {
    gardens(k, { palms: 5, people: 8, oranges: false });
    medinaRow(k, -50, 50, -14);
    medinaRow(k, -18, 34, 15);
    k.moving(stand(k, 9, 15), (s, o) => s.poly(o, '#efdcb4', [[0.5, 8.4, -4], [0.5, 8.4, 4], [6, 9.4, 4], [6, 9.4, -4]]), (object, seconds) => { object.rotation.z = 0.05 * Math.sin(seconds * 0.9); });
  } },
  { name: 'Lantern stall', at: 8045, build(k) {
    gardens(k, { palms: 4, people: 6, oranges: false, to: 42 });
    medinaRow(k, -45, 8, -14);
    medinaRow(k, 22, 40, -14);
    lanternStall(k, stand(k, 14, -12.6));
    fruitCart(k, beside(k, -8, 10.6, 0, 0.1));
    k.moving(stand(k, 2, 14), (s, o) => s.glow(() => { for (let i = 0; i < 5; i++) s.ball(o, 0, 0.5, -8 + i * 4, 0.16, '#ffc062', 0.24, 6, 4); }), (object, _seconds, gap) => { object.scale.setScalar(0.7 + 0.3 * cue(gap)); });
    for (const d of [-30, -16, 14]) plant(k, d, 15, 'oak', 5);
  } },
];
