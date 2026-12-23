import type { Frame, Kit, Point, Shapes } from './kit';
import type { Sight } from './land';
import {
  archPanel, beside, bench, bollard, cue, deckhouse, endWall, farQuay, floating, hull, link, moored, panel, passerby, paving, pick, plant,
  railing, roadWall, sash, shift, stretch, terrace, townHouse, waterRise, windows, type Glazing, type TownHouse, type Wall,
} from './world-east-parts';

const BRICK = '#8f4f41', YELLOW_BRICK = '#a98a64', PORTLAND = '#cfc4b0', SLATE = '#3f4a5c', GOLD = '#e2b04e';
const STEEL_BLUE = '#4f8fb8', PALE_BLUE = '#a9cfe0', WHITE = '#eee9de';
const YORK_STONE = ['#8d8479', '#878077'] as const, GRANITE = '#958e86';
const AMBER = '#ffbe63';
const QUAY_EDGE = 10.5;
/** Lap distance of the first tower, metres on to the second, and the height of the footbridges. */
const FIRST_TOWER = 8340, SECOND_TOWER = 86, WALKWAY = 25;
/** The towers are built at their true proportions, then drawn in to fit the view from the saddle. */
const TOWER_WIDE = 0.86, TOWER_TALL = 0.68;

const streetHouses: Array<Omit<TownHouse, 'width' | 'floors'>> = [
  { wall: YELLOW_BRICK, trim: WHITE, roof: SLATE, top: 'parapet', ground: 'door', accent: '#1f2c33' },
  { wall: BRICK, trim: WHITE, roof: SLATE, top: 'mansard', ground: 'shop', accent: '#264438' },
  { wall: PORTLAND, trim: WHITE, roof: SLATE, top: 'mansard', ground: 'arches', accent: '#5b2f2c' },
  { wall: '#9a6350', trim: WHITE, roof: SLATE, top: 'parapet', ground: 'door', accent: '#233a56' },
  { wall: '#b59a74', trim: WHITE, roof: SLATE, top: 'eaves', ground: 'shop', accent: '#5b2f2c' },
];

/** Three globes on a fluted iron column, as along the Embankment. */
function embankmentLamp(k: Shapes, f: Frame) {
  const iron = '#1f2b30';
  k.box(f, 0, -0.3, 0, 0.8, 0.95, 0.8, GRANITE);
  k.pillar(f, 0, 0.65, 0, 0.3, 0.6, iron, 0.14, 8);
  k.pillar(f, 0, 1.2, 0, 0.13, 2.6, iron, 0.09, 8);
  for (const y of [1.9, 3]) k.pillar(f, 0, y, 0, 0.2, 0.14, iron, 0.2, 8);
  for (const z of [-0.65, 0.65]) {
    k.beam(f, [0, 3.2, 0], [0, 3.05, z * 0.7], 0.08, iron);
    k.beam(f, [0, 3.05, z * 0.7], [0, 3.4, z], 0.08, iron);
  }
  for (const [y, z, r] of [[4.05, 0, 0.32], [3.65, -0.65, 0.25], [3.65, 0.65, 0.25]]) {
    k.glow(() => k.ball(f, 0, y, z, r, '#fff0c9', r, 9, 6));
    k.pillar(f, 0, y + r * 0.85, z, 0.1, 0.14, iron, 0.02, 6);
  }
}
/** Pavement, a granite parapet, lamps, benches and bare-limbed planes along the river. */
function embankment(k: Kit, side: 1 | -1, from: number, to: number, trees = true) {
  paving(k, { from, to, far: QUAY_EDGE, side, tints: YORK_STONE, edge: GRANITE, drop: 7 });
  for (let d = from; d < to; d += 3) {
    const f = beside(k, Math.min(d + 1.5, to - 1.5), side * (QUAY_EDGE - 0.3), 0, 0.25);
    k.box(f, 0, 0, 0, 0.5, 0.7, 3.04, GRANITE, 0.96 + 0.05 * k.random());
    k.box(f, 0, 0.7, 0, 0.72, 0.16, 3.06, '#aaa298');
  }
  for (let d = from + 8; d < to; d += 24) embankmentLamp(k, beside(k, d, side * (QUAY_EDGE - 0.4), 0, 0.6));
  for (let d = from + 20; d < to; d += 24) bench(k, beside(k, d, side * 9, Math.PI, 0.1), '#5d4634');
  if (trees) for (let d = from + 14; d < to; d += 24) plant(k, d, side * 9.3, 'oak', 7 + k.random() * 2, 0.1);
  const count = Math.round((to - from) / 14);
  for (let i = 0; i < count; i++) passerby(k, beside(k, from + 3 + k.random() * (to - from - 6), side * (5.8 + k.random() * 2), k.random() * 6, 0.1));
}
function londonStreet(k: Kit, from: number, to: number) {
  paving(k, { from, to, far: 13.4, side: -1, tints: YORK_STONE });
  terrace(k, { from, to, x: -13, styles: streetHouses, width: [6.5, 9.5], floors: [4, 5] });
  for (let d = from + 6; d < to; d += 24) embankmentLamp(k, beside(k, d, -6, 0, 0.1));
  const count = Math.round((to - from) / 10);
  for (let i = 0; i < count; i++) passerby(k, beside(k, from + 2 + k.random() * (to - from - 4), -6.6 - k.random() * 3.4, k.random() * 6, 0.1));
}
/** Brick wharves with cranes and lit loading bays on the far bank. */
function wharves(k: Kit, from: number, to: number, x: number) {
  farQuay(k, { from, to, x, depth: 14, up: -3, tint: '#5d5350', top: '#6c6461' });
  const side = Math.sign(x);
  for (let d = from, i = 0; d < to - 6; i++) {
    const w = Math.min(to - d, 10 + k.random() * 6), h = 12 + k.random() * 8, f = beside(k, d + w / 2, x + side * 4, 0, -3);
    const brick = [BRICK, '#7d4a3f', YELLOW_BRICK, '#9a5a48'][i % 4], front = roadWall(f, 0), floors = Math.floor(h / 3.2);
    k.box(f, 5, -3, 0, 10, h + 3, w, brick);
    if (i % 2) k.roof(f, 5, h, 0, 10.4, 3.4, w, SLATE, brick, 'x');
    else k.box(f, 5, h, 0, 10.5, 0.6, w + 0.2, PORTLAND, 0.8);
    windows(k, front, { width: w * 0.94, from: 0.4, floors, storey: 3.2, bays: Math.round(w / 2.6), w: 1.2, h: 1.9, lit: 0.42, style: { frame: '#b59a7f', glass: '#2b3a4c', lit: AMBER, arched: true, bars: false } });
    windows(k, endWall(f, w / 2, 5), { width: 9, from: 0.4, floors, storey: 3.2, bays: 3, w: 1.1, h: 1.8, lit: 0.3, style: { frame: '#b59a7f', glass: '#2b3a4c', lit: AMBER, bars: false } });
    k.beam(f, [0, h - 0.6, 0], [-2.6, h + 0.3, 0], 0.3, '#2c353c');
    k.beam(f, [-2.4, h + 0.2, 0], [-2.4, h - 4, 0], 0.08, '#2c353c');
    d += w;
  }
}
/** Plain blocks of the city beyond, which the haze turns into silhouettes. */
function skyline(k: Kit, from: number, to: number, x: number) {
  for (let d = from; d < to; d += 9 + k.random() * 7) {
    const w = 9 + k.random() * 9, h = 12 + 26 * k.random() ** 2, f = beside(k, d, x + (k.random() - 0.5) * 30, 0, -4);
    const tint = pick(k, ['#5d6675', '#6d6467', '#55607a', '#746b66']), front = roadWall(f, 0), end = endWall(f, w / 2, 5);
    k.box(f, 5, -3, 0, 10, h + 3, w, tint);
    if (k.random() < 0.4) k.box(f, 5, h, 0, 6, 3, w * 0.6, tint);
    k.glow(() => {
      for (let y = 2; y < h - 2; y += 2.8) for (let u = -w / 2 + 1.2; u < w / 2 - 0.6; u += 1.8) if (k.random() < 0.18) panel(k, front, u, y, 0.8, 1.2, '#d9a765', 0.06);
      for (let y = 2; y < h - 2; y += 2.8) for (let u = -3.6; u < 4; u += 1.8) if (k.random() < 0.18) panel(k, end, u, y, 0.8, 1.2, '#cfa06a', 0.06);
    });
  }
}
/** A red double-deck bus waiting at the kerb. */
function bus(k: Kit, f: Frame) {
  const red = '#c2332c', cream = '#efe2c4';
  k.box(f, 0, 0.45, 0, 2.4, 3.95, 9, red);
  k.box(f, 0, 4.4, 0, 2.2, 0.16, 8.6, '#d9d2c4');
  k.box(f, 0, 2.35, 0, 2.46, 0.14, 9.06, cream);
  k.glow(() => {
    for (const y of [1.35, 3]) {
      for (let i = 0; i < 6; i++) for (const side of [-1, 1]) k.box(f, side * 1.21, y, -3.6 + i * 1.42, 0.04, 0.85, 1.2, '#ffdf9e');
      for (const end of [-1, 1]) for (const x of [-0.55, 0.55]) k.box(f, x, y, end * 4.51, 0.95, 0.85, 0.04, '#ffe7b5');
    }
    for (const x of [-0.85, 0.85]) k.box(f, x, 0.75, 4.54, 0.3, 0.2, 0.05, '#ff6a4a');
  });
  for (const x of [-1.1, 1.1]) for (const z of [-2.9, 2.7]) for (let i = 0; i < 8; i++) {
    const rim = (n: number) => [x, 0.48 + 0.42 * Math.sin((n * Math.PI) / 4), z + 0.42 * Math.cos((n * Math.PI) / 4)] as const;
    k.beam(f, rim(i), rim(i + 1), 0.22, '#1e2227');
    k.poly(f, '#565d61', [[x * 1.12, 0.48, z], [x * 1.12, rim(i)[1], rim(i)[2]], [x * 1.12, rim(i + 1)[1], rim(i + 1)[2]]]);
  }
}
function telephoneKiosk(k: Kit, f: Frame) {
  const red = '#b92f2b';
  k.box(f, 0, -0.1, 0, 1, 2.45, 1, red);
  k.box(f, 0, 2.35, 0, 1.12, 0.22, 1.12, red);
  k.ball(f, 0, 2.55, 0, 0.62, red, 0.24, 4, 4);
  for (const wall of [roadWall(f, -0.5), endWall(f, 0.5)]) {
    k.glow(() => panel(k, wall, 0, 0.35, 0.72, 1.65, '#ffe6b0', 0.03));
    for (let i = 1; i < 6; i++) panel(k, wall, 0, 0.35 + i * 0.28, 0.72, 0.04, red, 0.05);
    for (const u of [-0.2, 0.2]) panel(k, wall, u, 0.35, 0.04, 1.65, red, 0.05);
    k.glow(() => panel(k, wall, 0, 2.38, 0.8, 0.14, '#fff2d0', 0.09));
  }
}

const GOTHIC: Glazing = { frame: '#eee3cc', glass: '#33405a', lit: AMBER, pointed: true };
/** The face of a bridge tower, seen along the road. */
function towerFace(k: Kit, wall: Wall) {
  for (const side of [-1, 1]) for (const [y, h] of [[2.5, 2.6], [8, 3.2], [14, 3.2], [20, 3]]) {
    for (const u of [12.3, 14.8]) sash(k, wall, side * u, y, 0.95, h, y > 5 && k.random() < 0.6, GOTHIC);
  }
  for (const u of [-6, -3, 0, 3, 6]) sash(k, wall, u, 23.2, 1.7, 5.4 - Math.abs(u) * 0.12, true, GOTHIC);
  for (const u of [-9.2, 9.2]) sash(k, wall, u, 23.6, 1, 3.6, false, GOTHIC);
  for (const y of [6.6, 12.6, 18.8]) for (const side of [-1, 1]) panel(k, wall, side * 13.5, y, 6.2, 0.35, '#e8dcc4', 0.18);
  for (const y of [21.9, 30]) panel(k, wall, 0, y, 33, 0.45, '#e8dcc4', 0.18);
  k.glow(() => panel(k, wall, 0, 31.4, 27, 0.13, '#ffd489', 0.2));
  // A stepped gable with a rose of light over the middle.
  k.poly((x, y, z) => wall(x, y, z), '#cabda5', [[-5, 32, 0.12], [5, 32, 0.12], [3.2, 34.6, 0.12], [0, 39, 0.12], [-3.2, 34.6, 0.12]]);
  sash(k, wall, 0, 33, 1.6, 3, true, GOTHIC);
}
/** One of the two great towers. The road runs through its pointed arch. */
function bridgeTower(k: Kit, f: Frame, foot: number) {
  const depth = 11, half = depth / 2, inner = 10.5, outer = 16.5, eaves = 32, stone = PORTLAND;
  for (const side of [-1, 1]) {
    k.box(f, side * 13.5, foot, 0, 9, -foot - 0.6, depth + 5, '#8d867c');
    for (const end of [-1, 1]) k.pillar(f, side * 13.5, foot, end * (half + 2.5), 4.4, -foot - 0.6, '#837c73', 4.4, 8);
    k.box(f, side * 13.5, -0.6, 0, 7, 0.9, depth + 1.4, '#aaa091');
    k.box(f, side * 13.5, 0, 0, 6, 22, depth, stone);
  }
  // The two halves of the pier are one mass in the river, below the road.
  k.box(f, 0, foot, 0, 18, -foot - 2.2, depth + 5, '#8d867c');
  k.box(f, 0, 22, 0, outer * 2, eaves - 22, depth, stone, 1.02);
  const steps = 14, spring = 10.5, rise = 9.8;
  const curve = (i: number) => {
    const t = (i / steps) * 2 - 1;
    return [t * inner, spring + rise * (1 - Math.abs(t) ** 2.1)] as const;
  };
  for (let i = 0; i < steps; i++) {
    const [[a, ay], [b, by]] = [curve(i), curve(i + 1)];
    for (const z of [-half, half]) {
      k.quad(stone, f(a, ay, z), f(b, by, z), f(b, 22, z), f(a, 22, z), 0.98);
      k.quad(i % 2 ? '#efe4cd' : '#dccfb6', f(a, ay, z * 1.02), f(b, by, z * 1.02), f(b * 0.93, by - 0.75, z * 1.02), f(a * 0.93, ay - 0.75, z * 1.02));
    }
    k.quad(i % 2 ? '#a39a8c' : '#958d81', f(a, ay, -half), f(b, by, -half), f(b, by, half), f(a, ay, half));
  }
  towerFace(k, (u, y, out = 0) => f(u, y, half + out));
  towerFace(k, (u, y, out = 0) => f(u, y, -half - out));
  for (const side of [-1, 1]) {
    const flank: Wall = (u, y, out = 0) => f(side * (outer + out), y, u);
    for (const y of [3, 9, 15, 24]) for (const u of [-2.8, 0, 2.8]) sash(k, flank, u, y, 1, 3.2, k.random() < 0.4, GOTHIC);
    // Blind arches line the passage over the road.
    const passage: Wall = (u, y, out = 0) => f(side * (inner - out), y, u);
    for (const u of [-3.2, 0, 3.2]) {
      archPanel(k, passage, u, 1.2, 2.3, 7.2, '#e6dac2', 0.06, true);
      archPanel(k, passage, u, 1.2, 1.7, 6.5, '#8d8479', 0.1, true);
    }
    for (const y of [0.5, 9.2]) panel(k, passage, 0, y, depth, 0.45, '#e6dac2', 0.12);
    // Turrets at the corners rise past the roof line.
    for (const end of [-1, 1]) {
      const [x, z] = [side * outer, end * half];
      k.pillar(f, x, 0, z, 1.75, 35, '#d9cdb7', 1.65, 8);
      for (const y of [6.6, 12.6, 18.8, 21.9, 30, 34.4]) k.pillar(f, x, y, z, 1.95, 0.5, '#eee3cc', 1.95, 8);
      k.glow(() => { for (let i = 0; i < 8; i += 2) k.box(f, x + Math.cos(i * 0.785 + 0.39) * 1.56, 31.4, z + Math.sin(i * 0.785 + 0.39) * 1.56, 0.4, 2.1, 0.4, AMBER); });
      k.pillar(f, x, 34.9, z, 1.95, 6.6, SLATE, 0.08, 8);
      k.ball(f, x, 41.7, z, 0.28, GOLD, 0.5, 6, 4);
      k.beam(f, [x, 41.8, z], [x, 43.4, z], 0.12, GOLD);
    }
  }
  // Steep slate roof between the turrets, with dormers and a gilded crest.
  const base = [[-14.6, -5.4], [14.6, -5.4], [14.6, 5.4], [-14.6, 5.4]], ridge = 45;
  k.box(f, 0, eaves, 0, outer * 2 - 1, 0.9, depth + 0.8, '#dccfb6');
  for (const [i, [x, z]] of base.entries()) {
    const [u, v] = base[(i + 1) % 4], crest = (p: number) => Math.sign(p) * 4.2;
    k.poly(f, SLATE, [[x, eaves + 0.9, z], [u, eaves + 0.9, v], [crest(u), ridge, Math.sign(v) * 0.4], [crest(x), ridge, Math.sign(z) * 0.4]], i % 2 ? 0.95 : 1.12);
  }
  for (const end of [-1, 1]) for (const x of [-8.5, 8.5]) {
    k.box(f, x, 33.6, end * 4.6, 1.8, 2.4, 1.8, '#dccfb6');
    k.roof(f, x, 36, end * 4.6, 2, 1.8, 2, SLATE, '#dccfb6', 'z');
    k.glow(() => k.box(f, x, 34, end * 5.52, 0.8, 1.4, 0.06, AMBER));
  }
  k.beam(f, [-4.2, ridge + 0.3, 0], [4.2, ridge + 0.3, 0], 0.4, GOLD);
  for (const x of [-4.2, 4.2]) k.beam(f, [x, ridge, 0], [x, ridge + 3.4, 0], 0.22, GOLD, 0.05);
}
/** The pair of high footbridges between the towers. */
function walkways(k: Kit, a: Frame, b: Frame) {
  for (const x of [-10, 10]) {
    const point = (t: number, y: number, side: number): Point => a(x + side, y, -6).lerp(b(x + side, y, 6), t);
    const bays = 16, h = 4.2;
    for (let i = 0; i < bays; i++) {
      const [t, next] = [i / bays, (i + 1) / bays];
      for (const side of [-1.5, 1.5]) {
        k.quad('#33506b', point(t, WALKWAY + 0.5, side * 0.8), point(next, WALKWAY + 0.5, side * 0.8), point(next, WALKWAY + h, side * 0.8), point(t, WALKWAY + h, side * 0.8));
        k.glow(() => k.quad('#ffd28a', point(t + 0.012, WALKWAY + 2.1, side * 0.86), point(next - 0.012, WALKWAY + 2.1, side * 0.86), point(next - 0.012, WALKWAY + 2.7, side * 0.86), point(t + 0.012, WALKWAY + 2.7, side * 0.86)));
        for (const y of [0.2, h]) link(k, point(t, WALKWAY + y, side), point(next, WALKWAY + y, side), 0.45, PALE_BLUE);
        link(k, point(t, WALKWAY + 0.2, side), point(next, WALKWAY + h, side), 0.2, WHITE);
        link(k, point(t, WALKWAY + h, side), point(next, WALKWAY + 0.2, side), 0.2, WHITE);
        link(k, point(t, WALKWAY, side), point(t, WALKWAY + h, side), 0.26, STEEL_BLUE);
      }
      k.quad('#46657c', point(t, WALKWAY, -1.5), point(next, WALKWAY, -1.5), point(next, WALKWAY, 1.5), point(t, WALKWAY, 1.5), 0.85);
      k.quad(SLATE, point(t, WALKWAY + h + 0.2, -1.8), point(next, WALKWAY + h + 0.2, -1.8), point(next, WALKWAY + h + 0.2, 1.8), point(t, WALKWAY + h + 0.2, 1.8));
    }
  }
}
/** A stiffened chain from a tower down to its abutment, with hangers to the deck. */
function chains(k: Kit, tower: number, shore: number) {
  const bays = 18;
  for (const x of [-10.6, 10.6]) {
    const chord = (t: number, deep: number) => {
      const y = 2.6 + 14 * (1 - Math.min(1, t / 0.8)) ** 2 + 2.6 * Math.max(0, (t - 0.8) / 0.2) ** 1.5;
      return k.along(tower + (shore - tower) * t, x, y + deep * 2.1 * Math.sin(Math.PI * Math.min(1, t / 0.8)));
    };
    for (let i = 0; i < bays; i++) {
      const [t, next] = [i / bays, (i + 1) / bays];
      link(k, chord(t, 0), chord(next, 0), 0.42, STEEL_BLUE);
      link(k, chord(t, 1), chord(next, 1), 0.42, STEEL_BLUE);
      link(k, chord(t, i % 2), chord(next, (i + 1) % 2), 0.2, WHITE);
      if (i) link(k, chord(t, 0), k.along(tower + (shore - tower) * t, x * 0.9, 0.2), 0.16, PALE_BLUE);
    }
  }
}
function abutment(k: Kit, along: number) {
  const f = stretch(beside(k, along, 0.001), 1, 0.75), foot = (waterRise(k, along) - 2) / 0.75;
  // The wall under the end of the deck, between road and river.
  k.box(f, 0, foot, 0, 21, -foot - 0.3, 4, '#8d867c');
  for (const side of [-1, 1]) {
    const x = side * 13.2;
    k.box(f, x, foot, 0, 7, -foot, 9, '#8d867c');
    k.box(f, x, 0, 0, 5, 11, 6, PORTLAND);
    for (const end of [-1, 1]) {
      const wall: Wall = (u, y, out = 0) => f(x + u, y, end * (3 + out));
      archPanel(k, wall, 0, 1, 2.6, 5.6, '#eee3cc', 0.05, true);
      archPanel(k, wall, 0, 1, 2, 5, '#5b5550', 0.1, true);
      k.glow(() => archPanel(k, wall, 0, 7.4, 0.9, 2, AMBER, 0.08, true));
    }
    archPanel(k, (u, y, out = 0) => f(side * (10.7 - out), y, u), 0, 1, 2.8, 6, '#eee3cc', 0.06, true);
    archPanel(k, (u, y, out = 0) => f(side * (10.7 - out), y, u), 0, 1, 2.1, 5.3, '#5b5550', 0.1, true);
    k.box(f, x, 11, 0, 5.8, 0.5, 6.8, '#eee3cc');
    for (const u of [-2, 2]) for (const z of [-2.5, 2.5]) k.pillar(f, x + u, 11.5, z, 0.6, 1.8, '#d9cdb7', 0.05, 6);
    k.poly(f, SLATE, [[x - 2.4, 11.5, 2.8], [x + 2.4, 11.5, 2.8], [x, 16, 0]], 1.1);
    k.poly(f, SLATE, [[x - 2.4, 11.5, -2.8], [x + 2.4, 11.5, -2.8], [x, 16, 0]], 0.9);
    for (const u of [-2.4, 2.4]) k.poly(f, SLATE, [[x + u, 11.5, -2.8], [x + u, 11.5, 2.8], [x, 16, 0]]);
    k.beam(f, [x, 15.8, 0], [x, 17.8, 0], 0.16, GOLD);
  }
}
/** `along` is the tower's own distance from the sight that builds it. */
function towerFrame(k: Kit, along: number, turn: number) {
  return stretch(beside(k, along, 0.001, turn), TOWER_WIDE, TOWER_TALL);
}
function bridgeDeck(k: Kit, from: number, to: number) {
  for (const side of [-1, 1] as const) {
    paving(k, { from, to, far: 9.6, side, tints: YORK_STONE, edge: STEEL_BLUE, drop: 2 });
    railing(k, { from, to, x: side * 9.1, up: 0.25, h: 1, step: 3, tint: PALE_BLUE, lattice: true, thick: 0.12 });
    for (let d = from + 14; d < to; d += 26) embankmentLamp(k, beside(k, d, side * 8.6, 0, 0.1));
  }
}
function nearTower(k: Kit) {
  const tower = towerFrame(k, 0, 0.1);
  bridgeTower(k, tower, (waterRise(k, 0) - 2) / TOWER_TALL);
  walkways(k, tower, towerFrame(k, SECOND_TOWER, -0.1));
  chains(k, -6, -74);
  abutment(k, -78);
  bridgeDeck(k, -76, 44);
}
/** A sight of its own, because the scenery that belongs to the first tower goes before the rider has left the bridge. */
function farTower(k: Kit) {
  bridgeTower(k, towerFrame(k, 0, -0.1), (waterRise(k, 0) - 2) / TOWER_TALL);
  chains(k, 6, 74);
  abutment(k, 78);
  bridgeDeck(k, 44 - SECOND_TOWER, 76);
}

function riverBus(k: Shapes, f: Frame) {
  hull(k, f, { length: 22, width: 5.6, h: 1.1, tint: '#2d3f55', rim: '#c9d2d6' });
  deckhouse(k, f, { z: 1.6, y: 0.95, w: 4.6, h: 2.1, length: 14, wall: '#d6dbda', roof: '#eceae2', glass: AMBER, lit: true, bays: 9 });
  deckhouse(k, f, { z: -3, y: 3.2, w: 2.8, h: 1.5, length: 2.6, wall: '#d6dbda', roof: '#2d3f55', glass: '#ffd896', lit: true });
}
function barge(k: Shapes, f: Frame) {
  hull(k, f, { length: 19, width: 5, h: 1.4, tint: '#4b3a38', rim: '#a3553a' });
  for (let i = 0; i < 5; i++) k.roof(f, 0, 1.4, -5 + i * 2.5, 4, 1.1, 2.4, i % 2 ? '#3c4a52' : '#46555d', '#46555d', 'x');
  deckhouse(k, f, { z: 7.6, y: 1.2, w: 2.6, h: 1.9, length: 2.4, wall: '#5a7a6b', roof: '#e2d6bd', glass: AMBER, lit: true });
}
function launch(k: Shapes, f: Frame) {
  hull(k, f, { length: 16, width: 4.4, h: 1.3, tint: '#26405c', belt: GOLD });
  deckhouse(k, f, { z: 1.2, y: 1.1, w: 3.2, h: 1.9, length: 8.4, wall: '#efe3c8', roof: '#a8743f', glass: AMBER, lit: true });
  k.pillar(f, 0, 3.1, 2, 0.08, 3, '#a8743f', 0.05, 5);
}
/** A slender glass spire of leaning planes that do not quite meet at the tip. */
function glassSpire(k: Kit, along: number, x: number) {
  const f = beside(k, along, x, 0.3, -4), h = 58, r = 10;
  const corners = [[-1, -0.7], [-0.75, 1], [0.9, 0.85], [1, -0.9]], floors = 22;
  for (const [side, [x0, z0]] of corners.entries()) {
    const [x1, z1] = corners[(side + 1) % 4], top = h * [1, 0.95, 0.98, 0.92][side];
    const at = (u: number, v: number) => {
      const share = 1 - 0.94 * v, [a, b] = [u * 0.94 + 0.03, 1 - (u * 0.94 + 0.03)];
      return f((x0 * b + x1 * a) * r * share, top * v, (z0 * b + z1 * a) * r * share);
    };
    for (let floor = 0; floor < floors; floor++) {
      const [v, next] = [floor / floors, (floor + 0.82) / floors];
      for (let i = 0; i < 5; i++) {
        const draw = (tint: string) => k.quad(tint, at(i / 5 + 0.01, v), at((i + 1) / 5 - 0.01, v), at((i + 1) / 5 - 0.01, next), at(i / 5 + 0.01, next));
        if (k.random() < 0.3 && floor < floors - 2) k.glow(() => draw(['#d8a45c', '#a98a66', '#7f93a8'][i % 3]));
        else draw(i % 2 ? '#6d8aa6' : '#5c7893');
      }
      k.quad('#3f546c', at(0, next), at(1, next), at(1, (floor + 1) / floors), at(0, (floor + 1) / floors));
    }
  }
}
/** The clock tower of Parliament and part of the long riverside front beside it. */
function clockTower(k: Kit, along: number, x: number) {
  const f = shift(beside(k, along, x, 0.25, -3), 0, 0, 0, 0, 0.56), stone = '#c9ac78', pale = '#e0c896', w = 8;
  k.box(f, 0, -5, 0, w, 49, w, stone);
  const faces: Wall[] = [roadWall(f, -w / 2), endWall(f, w / 2)];
  for (const wall of faces) {
    for (const u of [-3.6, -1.2, 1.2, 3.6]) panel(k, wall, u, 0, 0.4, 42, pale, 0.18);
    for (let y = 3; y < 40; y += 4.4) {
      for (const u of [-2.4, 0, 2.4]) archPanel(k, wall, u, y, 1, 3.1, y % 3 < 1 ? '#6b5a4a' : '#57493f', 0.08, true);
      panel(k, wall, 0, y + 3.5, w, 0.3, pale, 0.2);
    }
  }
  k.box(f, 0, 44, 0, w + 1.4, 9.4, w + 1.4, stone);
  k.box(f, 0, 53.4, 0, w + 2, 0.7, w + 2, pale);
  for (const wall of [roadWall(f, -(w + 1.4) / 2), endWall(f, (w + 1.4) / 2)]) {
    const dial = (r: number, tint: string, out: number) => {
      for (let i = 0; i < 20; i++) {
        const rim = (n: number) => wall(Math.cos((n * Math.PI) / 10) * r, 48.7 + Math.sin((n * Math.PI) / 10) * r, out);
        k.face(tint, 1, wall(0, 48.7, out), rim(i), rim(i + 1));
      }
    };
    dial(4.1, GOLD, 0.08);
    k.glow(() => dial(3.7, '#fff3cf', 0.14));
    for (let i = 0; i < 12; i++) {
      const angle = (i * Math.PI) / 6;
      panel(k, wall, Math.cos(angle) * 3.15, 48.45 + Math.sin(angle) * 3.15, 0.28, 0.5, '#2b2f36', 0.2);
    }
    // Ten past ten.
    for (const [angle, length, thick] of [[0.52, 2.9, 0.26], [2.53, 2, 0.36]]) {
      const [c, s] = [Math.cos(angle), Math.sin(angle)], side = thick / 2;
      k.quad('#1f242b', wall(-s * side, 48.7 + c * side, 0.24), wall(s * side, 48.7 - c * side, 0.24), wall(c * length + s * side, 48.7 + s * length - c * side, 0.24), wall(c * length - s * side, 48.7 + s * length + c * side, 0.24));
    }
  }
  const pyramid = (y: number, r: number, h: number, top: number, tint: string) => {
    for (let i = 0; i < 4; i++) {
      const [a, b] = [i, i + 1].map((n) => (n * Math.PI) / 2 + Math.PI / 4), corner = (angle: number, radius: number, up: number) => f(Math.cos(angle) * radius * 1.414, up, Math.sin(angle) * radius * 1.414);
      k.quad(tint, corner(a, r, y), corner(b, r, y), corner(b, top, y + h), corner(a, top, y + h), i % 2 ? 0.9 : 1.1);
    }
  };
  pyramid(54.1, 4.7, 6, 2.5, SLATE);
  k.box(f, 0, 60.1, 0, 4.8, 3, 4.8, pale);
  k.glow(() => { for (const u of [-1.4, 0, 1.4]) { k.box(f, u, 60.7, 2.42, 0.7, 1.7, 0.05, AMBER); k.box(f, -2.42, 60.7, u, 0.05, 1.7, 0.7, AMBER); } });
  pyramid(63.1, 2.8, 9.5, 0.08, SLATE);
  k.beam(f, [0, 72, 0], [0, 75, 0], 0.25, GOLD);
  for (const u of [-1, 1]) for (const v of [-1, 1]) k.pillar(f, u * 4.6, 53.4, v * 4.6, 0.55, 5, pale, 0.05, 6);
  // The palace runs on beside it, all buttresses and pinnacles.
  k.box(f, 5, -5, -38, 12, 21, 66, stone);
  const front = roadWall(f, -1);
  for (let i = 0; i < 17; i++) {
    const z = -7 - i * 3.9;
    k.box(f, -1.2, -5, z, 0.9, 23, 0.7, pale);
    k.pillar(f, -1.2, 18, z, 0.5, 3, pale, 0.03, 6);
    for (const y of [1, 6, 11]) sash(k, front, z - 1.95, y, 1.7, 3.3, k.random() < 0.45, { frame: pale, glass: '#3c4250', lit: AMBER, pointed: true });
  }
  k.box(f, 5, 16, -38, 11, 0.6, 66, pale);
  for (const u of [-3.6, 0, 3.6]) for (const y of [1, 6, 11]) sash(k, endWall(f, -5, 5), u, y, 1.9, 3.3, k.random() < 0.6, { frame: pale, glass: '#3c4250', lit: AMBER, pointed: true });
}
function coffeeKiosk(k: Kit, f: Frame) {
  const green = '#24483c', front = roadWall(f, 0);
  k.box(f, 1.7, -1, 0, 3.4, 4, 5, green);
  for (const [wall, w] of [[front, 5], [endWall(f, 2.5, 1.7), 3.4]] as ReadonlyArray<readonly [Wall, number]>)
    for (let i = 0; i < Math.round(w / 0.85); i++) panel(k, wall, -w / 2 + 0.42 + i * 0.85, 0.15, 0.62, 0.75, '#2f5a4b', 0.04);
  k.glow(() => panel(k, front, 0, 1.15, 2.6, 1.35, AMBER, 0.05));
  k.box(f, -0.25, 1, 0, 0.6, 0.09, 3, GOLD);
  passerby(k, shift(f, 0.35, 0.25, 0.3), '#efe2c4');
  for (const z of [-0.8, 0.9]) k.pillar(f, -0.3, 1.09, z, 0.09, 0.2, WHITE, 0.11, 6);
  k.box(f, 1.7, 3, 0, 4.4, 0.18, 6, '#1d3a31');
  k.roof(f, 1.7, 3.18, 0, 4.2, 1, 5.8, '#4b5a5c', green, 'z');
}
/** Bollards on the river side that carry on past the lap line into Lisbon. */
function mooringPosts(k: Kit, from: number, to: number) {
  for (let d = from; d < to; d += 9) bollard(k, beside(k, d, 9.2));
}

export const london: Sight[] = [
  { name: 'London street', at: 8150, build(k) {
    londonStreet(k, -60, 50);
    embankment(k, 1, -58, 50);
    bus(k, beside(k, 6, -8.8, 0, 0.1));
    telephoneKiosk(k, beside(k, -10, -10.4, 0, 0.1));
    telephoneKiosk(k, beside(k, -11.6, -10.4, 0, 0.1));
    wharves(k, -20, 50, 74);
  } },
  { name: 'River bus', at: 8240, build(k) {
    londonStreet(k, -40, 8);
    embankment(k, -1, 8, 24, false);
    embankment(k, 1, -40, 24, true);
    wharves(k, -40, 60, 74);
    wharves(k, 0, 60, -78);
    k.moving(floating(k, 30, 34, -0.1), riverBus, (object, seconds, gap) => { object.position.set(0, 0.06 * Math.sin(seconds), 12 - 16 * cue(gap)); });
  } },
  { name: 'Tower Bridge', at: FIRST_TOWER, build: nearTower },
  { name: 'Tower Bridge, south tower', at: FIRST_TOWER + SECOND_TOWER, build: farTower },
  { name: 'Tower Bridge wharves', at: 8380, build(k) {
    wharves(k, -80, 80, 78);
    wharves(k, -80, 80, -80);
    for (const x of [-125, 125]) skyline(k, -120, 100, x);
  } },
  { name: 'Working barge', at: 8560, build(k) {
    k.moving(floating(k, 6, -34, 0.15), barge, (object, seconds, gap) => { object.position.set(0, 0.07 * Math.sin(seconds * 0.8), 6 - 10 * cue(gap)); });
    embankment(k, -1, -58, 40);
    embankment(k, 1, -58, 40);
    wharves(k, -100, 40, -80);
    wharves(k, -100, -20, 78);
  } },
  { name: 'Glass spire', at: 8660, build(k) {
    embankment(k, -1, -60, 40);
    embankment(k, 1, -60, 40);
    for (const x of [-125, 130]) skyline(k, -80, 100, x);
    glassSpire(k, 24, 100);
    wharves(k, -120, 40, 78);
    wharves(k, -60, 0, -80);
    moored(k, floating(k, 0, 25), (s, o) => barge(s, o));
  } },
  { name: 'Clock tower', at: 8750, build(k) {
    embankment(k, -1, -50, 6);
    embankment(k, 1, -50, 50);
    clockTower(k, 24, -54);
    for (const x of [-120, 125]) skyline(k, 10, 150, x);
    farQuay(k, { from: -50, to: 100, x: -48, depth: 50, up: -3, tint: '#6d655c', top: '#7a7268' });
    wharves(k, -50, 50, 78);
    moored(k, floating(k, 18, -26, 0.1), (s, o) => riverBus(s, o));
  } },
  { name: 'Moored launch', at: 8850, build(k) {
    embankment(k, -1, -94, 0);
    londonStreet(k, 0, 50);
    embankment(k, 1, -50, 50);
    moored(k, floating(k, 14, 25), (s, o) => launch(s, o));
    moored(k, floating(k, -16, 27), (s, o) => launch(s, o), 2);
    wharves(k, -50, 50, 82);
  } },
  { name: 'Coffee kiosk', at: 8950, build(k) {
    paving(k, { from: -50, to: 50, far: 14, side: -1, tints: YORK_STONE });
    paving(k, { from: -50, to: 50, far: QUAY_EDGE, side: 1, tints: YORK_STONE, edge: GRANITE, drop: 6 });
    mooringPosts(k, -46, 50);
    wharves(k, -50, 40, 84);
    // The square is closed by houses set well back, so the start of the next lap stays open.
    terrace(k, { from: -48, to: 50, x: -27, styles: streetHouses, width: [7, 10], floors: [3, 4], grounded: true });
    townHouse(k, beside(k, -44, -13, 0, 0.1), { ...streetHouses[2], width: 11, floors: 4 });
    coffeeKiosk(k, beside(k, 2, -11.5, 0, 0.1));
    const shutter = beside(k, 2, -11.5, 0, 0.1);
    k.moving(shutter, (s, o) => s.box(o, -0.12, 1.15, 0, 0.06, 1.35, 2.7, '#2f5a4b'), (object, _seconds, gap) => {
      const lift = cue(gap);
      object.position.y = lift * 1.3;
      object.scale.y = 1 - lift * 0.55;
    });
    for (const d of [-30, -16, 16, 30]) plant(k, d, -12, 'oak', 6, 0.1);
    for (const d of [-24, 22]) bench(k, beside(k, d, -9.4, Math.PI, 0.1), '#5d4634');
    for (const d of [-38, -10]) embankmentLamp(k, beside(k, d, -6.2, 0, 0.1));
    for (let i = 0; i < 6; i++) passerby(k, beside(k, -32 + i * 9 + k.random() * 4, -6.8 - k.random() * 2.4, k.random() * 6, 0.1));
  } },
];
