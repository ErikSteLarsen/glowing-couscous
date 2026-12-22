import { tree } from './flora';
import type { Kit } from './kit';
import type { Sight } from './land';
import { beast, herd, sheep, swan } from './riverside-animals';
import { hull, moored, skiff } from './riverside-boats';
import { platform, wheel } from './riverside-buildings';
import { hayRoll, wall } from './riverside-farm';
import { bike, crowd, fence, link, parasol, pick, shift, stripes, TEAM, TINT } from './riverside-parts';
import { person } from './props';

/** Metres before and after the sight, and the side of the road. */
type Stretch = { from: number; to: number; side: 1 | -1 };

const POPPIES = ['#e8432f', '#f0603c', '#d93636'];
const BUTTERCUPS = ['#ffd02e', '#ffe066', '#fff3b0'];
const CORNFLOWERS = ['#4a6fd0', '#6d8fe6', '#fff8ea'];
const CLOVER = ['#d977b4', '#eba3cf', '#b46bc4'];
const DAISIES = ['#ffffff', '#fff5e4', '#ffd95a'];
const IRISES = ['#ffd02e', '#8a63d2', '#a98ae6'];
const LUPINS = ['#7a5fd0', '#d96aa8', '#f7b7cf'];
const LAVENDER = ['#8f6fd0', '#a288e0', '#7d5fc0'];
const FLAX = ['#5f8fe0', '#7fa9ee', '#6c9be6'];
const RAPE = ['#f2d21f', '#ffe14a', '#e9c81c'];
const SAND = ['#cbbfa6', '#b9ab92', '#ddd2ba'];

/** Wild flowers in loose clumps: open cups, or tall spikes such as lupins. */
function flowers(k: Kit, o: Stretch & { tints: readonly string[]; near?: number; far?: number; count?: number; tall?: number; spikes?: boolean }) {
  const { from, to, side, tints, near = 5.4, far = 15, count = 380, spikes = false, tall = spikes ? 0.55 : 0.4 } = o;
  const each = 19;
  for (let clump = 0; clump < count / each; clump++) {
    const along = from + k.random() * (to - from), out = near + (far - near) * k.random() ** 1.3, tint = pick(k, tints);
    for (let i = 0; i < each; i++) {
      const x = Math.max(near, out + (k.random() + k.random() - 1) * 2.6);
      const f = k.ground(along + (k.random() + k.random() - 1) * 4.5, side * x);
      if (f.base.y < k.afloat(along, side * x).base.y + 0.2) continue;
      const h = tall * (0.6 + k.random() * 0.7), size = 0.8 + k.random() * 0.5;
      k.poly(f, TINT.leaf, [[-0.03, -0.1, 0], [0.03, -0.1, 0], [0, h, 0]]);
      if (spikes) {
        k.poly(f, tint, [[-0.09 * size, h, 0], [0, h + 0.5 * size, 0], [0.09 * size, h, 0], [0, h - 0.12, 0]], 1.08);
        k.poly(f, tint, [[0, h, -0.09 * size], [0, h + 0.5 * size, 0], [0, h, 0.09 * size], [0, h - 0.12, 0]], 0.9);
        continue;
      }
      const petal = (n: number): [number, number, number] => [Math.cos(n * 1.57 + i) * 0.12 * size, h + (0.07 + (n % 2) * 0.03) * size, Math.sin(n * 1.57 + i) * 0.12 * size];
      for (let n = 0; n < 4; n++) k.poly(f, tint, [[0, h - 0.06, 0], petal(n), petal(n + 1)], 0.88 + n * 0.08);
    }
  }
}

/** Metres from the road where the bank meets the water, or null when there is none nearby. */
function waterline(k: Kit, along: number, side: number) {
  for (let x = 9; x < 42; x += 0.5) if (k.ground(along, side * x).base.y < k.afloat(along, side * x).base.y) return x;
  return null;
}
/** Reeds, bulrushes and pale stones where the bank meets the water. */
function waterside(k: Kit, { from, to, side }: Stretch) {
  for (let d = from; d < to; d += 1.4) {
    const edge = waterline(k, d, side);
    if (edge === null) continue;
    if (k.random() < 0.3) {
      const f = k.ground(d, side * (edge - 0.4 - k.random() * 1.6)), r = 0.4 + k.random() * 0.8;
      k.ball(f, 0, 0.1, 0, r, pick(k, SAND), r * 0.7, 6, 3);
      k.ball(f, r * 0.9, 0, 0.5, r * 0.6, pick(k, SAND), r * 0.4, 5, 3);
    }
    // Long gaps between the reed beds leave the water in view.
    if (Math.sin(d * 0.16 + side) < -0.25) continue;
    for (let clump = 0; clump < 2; clump++) {
      const f = k.afloat(d + k.random(), side * (edge - 0.8 + k.random() * 3));
      for (let n = 0; n < 5; n++) {
        const angle = n * 1.3, h = 1.3 + k.random() * 1.5, [c, s] = [Math.cos(angle), Math.sin(angle)];
        k.poly(f, n % 2 ? '#6a9c4a' : '#93bb5c', [[c * 0.2 - 0.12, -0.3, s * 0.2], [c * 0.2 + 0.12, -0.3, s * 0.2], [c * 0.7, h, s * 0.7]]);
        if (n === 0) k.pillar(f, c * 0.35, h * 0.75, s * 0.35, 0.1, 0.5, '#6b4128', 0.1, 5);
      }
    }
  }
}
/** A small jetty at the foot of the bank with a boat beside it. */
function jetty(k: Kit, along: number, side: number, tint: string) {
  const edge = waterline(k, along, side);
  if (edge === null) return;
  platform(k, k.afloat(along, side * (edge + 2.5)), 7, 2, 0.8);
  moored(k, along + 3, side * (edge + 4.5), (s, o) => skiff(s, o, tint));
  person(k, k.afloat(along, side * (edge + 4), 0, 0.8), 0, 0, { top: tint, cheer: true });
}
/** A bench with a bicycle leaning nearby and someone enjoying the view. */
function bench(k: Kit, along: number, x: number, tint: string) {
  const f = k.ground(along, x);
  for (const z of [-0.8, 0.8]) k.box(f, 0, -0.4, z, 0.5, 0.85, 0.12, TINT.dark);
  k.box(f, 0, 0.45, 0, 0.6, 0.1, 2.2, TINT.plank);
  k.box(f, -0.3, 0.6, 0, 0.1, 0.5, 2.2, TINT.plank);
  person(k, k.ground(along + 2, x + Math.sign(x) * 0.6), 0, 0, { top: tint });
  bike(k, k.ground(along - 2.6, x), tint);
}
/** A hedge has many bushes, so each is drawn as simply as a tree this many metres away. */
const HEDGE_DETAIL = 30;
function hedgerow(k: Kit, from: number, to: number, x: number) {
  for (let d = from; d <= to; d += 2.6) tree(k.face, k.ground(d, x + k.random() * 0.8).base, 'hedge', 1.3 + k.random() * 0.8, HEDGE_DETAIL, k.random());
}
function beehives(k: Kit, along: number, x: number, count = 6) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + i * 2, x + Math.sign(x) * (i % 2) * 1.6), tint = [TINT.milk, TINT.sky, TINT.brass, TINT.pink][i % 4];
    for (const u of [-0.35, 0.35]) k.box(f, u, -0.3, 0, 0.1, 0.65, 0.8, TINT.wood);
    for (let n = 0; n < 3; n++) k.box(f, 0, 0.35 + n * 0.36, 0, 0.95, 0.32, 0.95, tint, 1 - n * 0.05);
    k.box(f, -0.48, 0.42, 0, 0.05, 0.1, 0.5, TINT.dark);
    k.roof(f, 0, 1.43, 0, 1.2, 0.35, 1.2, TINT.slate, tint);
  }
}
/** Hand-raked cones of drying hay, in rows. */
function haycocks(k: Kit, { from, to, side }: Stretch, near = 11, rows = 3) {
  for (let row = 0; row < rows; row++) for (let d = from + row * 3; d <= to; d += 9) {
    const f = k.ground(d + k.random() * 2, side * (near + row * 7 + k.random() * 2)), size = 0.85 + k.random() * 0.35;
    k.pillar(f, 0, -0.3, 0, 1.5 * size, 1.4 * size, '#d9b24a', 1.15 * size, 9);
    k.pillar(f, 0, 1.4 * size - 0.3, 0, 1.25 * size, 1.5 * size, TINT.straw, 0.12, 9);
  }
}
/** A shallow pond that lies in the grass, with ducks, stones and reeds round it. */
function pond(k: Kit, along: number, x: number, birds: number) {
  const side = Math.sign(x), sides = 16;
  const rim = (i: number, r: number) => {
    const angle = (i * 2 * Math.PI) / sides, wobble = r * (1 + 0.14 * Math.sin(angle * 3));
    return k.ground(along + Math.sin(angle) * wobble * 1.5, x + side * Math.cos(angle) * wobble, 0, 0.07).base;
  };
  const middle = k.ground(along, x, 0, 0.07).base;
  for (let i = 0; i < sides; i++) {
    k.quad('#b39a6c', rim(i, 4), rim(i + 1, 4), rim(i + 1, 3.4), rim(i, 3.4));
    k.face(i % 2 ? '#4fa3b8' : '#5aafc3', 1, middle, rim(i, 3.4), rim(i + 1, 3.4));
    if (i % 3 === 0) k.ball(k.ground(along + Math.sin(i) * 6, x + side * Math.cos(i) * 4), 0, 0, 0, 0.5, pick(k, SAND), 0.35, 6, 3);
  }
  for (let i = 0; i < birds; i++) swan(k, k.ground(along - 2.5 + i * 1.4, x + side * (k.random() * 2 - 1), k.random() * 2), i ? 0.55 : 0.8, i % 2 ? '#c9a46a' : '#ffffff');
}
function cabbages(k: Kit, { from, to, side }: Stretch, near = 9.5, far = 25) {
  const greens = ['#7fb069', '#9b6fb0', '#a8cf6a', '#5f9e86'];
  let row = 0;
  for (let x = near; x < far; x += 1.9, row++) {
    for (let d = from; d < to; d += 3) link(k, k.ground(d, side * x).base, k.ground(d + 3, side * x).base, 0.5, '#8a6547');
    for (let d = from; d < to; d += 1.8 + row * 0.12) k.ball(k.ground(d + k.random() * 0.3, side * x), 0, 0.34, 0, 0.5, greens[(row >> 1) % 4], 0.34, 5, 3);
  }
}
/** Small ridge tents with a flag line of washing between them. */
function camp(k: Kit, along: number, x: number, count = 4) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + i * 5.5, x + Math.sign(x) * (i % 2) * 5, 0.3), tint = TEAM[(i * 2 + 1) % 8];
    k.roof(f, 0, -0.1, 0, 2.6, 2, 3.6, tint, TINT.milk, 'z');
    k.poly(f, TINT.dark, [[-0.6, -0.1, 1.84], [0.6, -0.1, 1.84], [0, 1.5, 1.84]]);
    for (const u of [-1, 1]) k.beam(f, [0, 1.9, u * 1.9], [0, 0, u * 3], 0.04, TINT.milk);
  }
  crowd(k, along + 3, x - Math.sign(x) * 2.5, 4, 0.3);
}
/** A round-cornered camper van with a striped awning. */
function camper(k: Kit, along: number, x: number, tint: string) {
  const f = k.ground(along, x);
  k.box(f, 0, 0.45, 0, 2, 1, 4.6, tint);
  k.box(f, 0, 1.45, 0.1, 1.9, 0.85, 4.2, TINT.milk);
  k.box(f, 0, 1.55, 0.1, 1.94, 0.6, 3.6, TINT.glass);
  k.box(f, 0, 1.55, 0.1, 1.6, 0.6, 4.26, TINT.glass);
  k.box(f, 0, 2.3, 0.1, 1.7, 0.18, 3.9, tint);
  for (const u of [-0.85, 0.85]) for (const z of [-1.4, 1.4]) wheel(k, f, u, 0.42, z, 0.42, undefined, TINT.milk, 0.3);
  for (const u of [-0.65, 0.65]) k.ball(f, u, 1, 2.32, 0.18, TINT.brass, 0.18, 6, 4);
  parasol(k, k.ground(along + 5, x), tint);
}
/** Upturned racing boats on trestles. */
function boatRack(k: Kit, along: number, x: number, tints: readonly string[]) {
  const f = k.ground(along, x);
  for (const z of [-3, 3]) {
    k.box(f, tints.length * 0.7 - 0.7, 0.8, z, tints.length * 1.4 + 0.4, 0.12, 0.15, TINT.wood);
    for (let i = 0; i <= tints.length; i++) k.beam(f, [i * 1.4 - 0.7, -0.4, z], [i * 1.4 - 0.7, 0.85, z], 0.12, TINT.wood);
  }
  tints.forEach((tint, i) => hull(k, (u, y, z) => f(i * 1.4 + u, 1.45 - y, z), 10, 1, 0.45, tint, tint));
}
function hens(k: Kit, along: number, x: number, count = 9) {
  for (let i = 0; i < count; i++) {
    const f = shift(k.ground(along + (k.random() - 0.5) * 10, x + Math.sign(x) * k.random() * 5, k.random() * 6), 0, 0, 0, 0, 0.9 + k.random() * 0.3);
    const tint = pick(k, ['#ffffff', '#b8693b', '#d99a4a']);
    k.ball(f, 0, 0.38, 0, 0.26, tint, 0.24, 6, 4);
    k.beam(f, [0, 0.45, 0.1], [0, 0.78, 0.36], 0.2, tint, 0.06);
    k.beam(f, [0, 0.4, -0.12], [0, 0.74, -0.24], 0.16, tint, 0.13);
    k.ball(f, 0, 0.84, -0.24, 0.07, TINT.red, 0.09, 5, 3);
    k.beam(f, [0, 0, 0], [0, 0.25, 0], 0.07, TINT.orange);
  }
}
function flock(k: Kit, along: number, x: number, count: number) {
  for (let i = 0; i < count; i++) sheep(k, k.ground(along + (k.random() - 0.5) * 22, x + Math.sign(x) * k.random() * 8, k.random() * 6), i % 6 === 5);
}
/** A field of one crop in rows, thick with flower heads. */
const field = (at: number, side: 1 | -1, tints: readonly string[], o: { reach?: number; near?: number; far?: number; width?: number; tall?: number } = {}): Sight => {
  const { reach = 40, near = 10, far = 40, width = 2.6, tall = 0.6 } = o;
  const across = side < 0 ? ([-far - 2, -near + 0.5] as const) : ([near - 0.5, far + 2] as const);
  return { name: 'Field in bloom', at, clear: [[-reach, reach, ...across]], build: (k) => stripes(k, { from: -reach, to: reach, side, near, far, tints, width, tall, heads: 7 }) };
};
/** Reeds and stones for a whole stretch of river, in pieces that each belong to one section. */
const banks = (from: number, to: number, side: 1 | -1): Sight[] =>
  Array.from({ length: Math.round((to - from) / 80) }, (_, i) => ({ name: 'Reedy bank', at: from + 40 + i * 80, build: (k) => waterside(k, { from: -40, to: 40, side }) }));

/** Plain drifts of flowers between the busier places. */
const DRIFTS: ReadonlyArray<readonly [at: number, side: 1 | -1, tints: readonly string[]]> = [
  [130, 1, DAISIES], [450, 1, BUTTERCUPS], [1280, 1, DAISIES], [1770, 1, CLOVER], [2810, 1, BUTTERCUPS], [3150, 1, DAISIES],
  [4440, 1, CORNFLOWERS], [4690, 1, BUTTERCUPS], [4870, 1, POPPIES], [5950, -1, BUTTERCUPS], [5960, 1, DAISIES], [6190, -1, IRISES],
  [6390, 1, CLOVER], [6440, -1, BUTTERCUPS], [6800, 1, CLOVER], [6930, 1, DAISIES], [7160, 1, POPPIES], [8580, 1, BUTTERCUPS], [8800, 1, CLOVER], [9120, 1, POPPIES], [9840, -1, DAISIES],
];

/** The meadows, crops and small life between the landmarks. */
export const verges: Sight[] = [
  { name: 'Parkland lupins', at: 790, build(k) { flowers(k, { from: -45, to: 45, side: 1, tints: LUPINS, spikes: true, far: 17 }); } },
  { name: 'Cut logs', at: 1040, clear: [[-6, 8, 8, 15]], build(k) { const f = k.ground(0, 12); for (const [x, y] of [[-1.1, 0], [0, 0], [1.1, 0], [-0.55, 0.95], [0.55, 0.95], [0, 1.9]]) { k.pillar((u, v, w) => f(x + u, y + 0.5 + w, v - 2), 0, 0, 0, 0.54, 4, TINT.wood, 0.54, 8); k.pillar((u, v, w) => f(x + u, y + 0.5 + w, v + 2), 0, 0, 0, 0.42, 0.04, '#e0b783', 0.42, 8); } flowers(k, { from: -35, to: 35, side: 1, tints: DAISIES }); } },
  field(1520, 1, [TINT.sky, TINT.lilac, TINT.milk], { reach: 36, near: 9.5, far: 42, width: 3.7, tall: 0.45 }),

  ...banks(1980, 2600, 1),
  { name: 'River poppies', at: 2060, build(k) { flowers(k, { from: -48, to: 48, side: 1, tints: POPPIES, far: 13 }); } },
  { name: 'View over the river', at: 2150, build(k) { bench(k, 0, 7.6, TINT.brass); flowers(k, { from: -40, to: 45, side: 1, tints: DAISIES, far: 12 }); flowers(k, { from: -45, to: 45, side: -1, tints: POPPIES, far: 12, count: 260 }); } },
  { name: 'Bank sheep', at: 2390, build(k) { flock(k, 0, 8, 8); flowers(k, { from: -45, to: 45, side: 1, tints: CORNFLOWERS, far: 13 }); } },
  { name: 'Poppies in the wheat', at: 2480, build(k) { flowers(k, { from: -48, to: 48, side: -1, tints: [...POPPIES, CORNFLOWERS[0]], far: 17, count: 500 }); beehives(k, 5, 8, 6); jetty(k, 30, 1, TINT.red); } },
  { name: 'Haycocks', at: 2580, clear: [[-32, 22, -34, -14]], build(k) { haycocks(k, { from: -28, to: 18, side: -1 }, 16, 2); flowers(k, { from: -45, to: 25, side: 1, tints: POPPIES, far: 13 }); flowers(k, { from: -45, to: 30, side: -1, tints: CORNFLOWERS, far: 10.5, count: 290 }); } },

  { name: 'Lineside lupins', at: 2700, build(k) { flowers(k, { from: -48, to: 48, side: -1, tints: LUPINS, spikes: true, near: 5.6, far: 10.5 }); } },
  { name: 'Lineside daisies', at: 3010, build(k) { flowers(k, { from: -48, to: 48, side: -1, tints: DAISIES, near: 5.6, far: 10.5 }); } },
  field(3060, 1, RAPE, { near: 11 }),
  { name: 'Lineside poppies', at: 3300, build(k) { flowers(k, { from: -48, to: 48, side: -1, tints: POPPIES, near: 5.6, far: 10.5 }); flowers(k, { from: -20, to: 48, side: 1, tints: CLOVER }); } },
  { name: 'Duck pond', at: 3410, clear: [[-9, 9, 8, 20]], build(k) { pond(k, 0, 13.5, 5); flowers(k, { from: -45, to: 40, side: -1, tints: CORNFLOWERS, near: 5.6, far: 10.5, count: 290 }); } },

  ...[3540, 3630, 3720, 3810].map((at): Sight => ({ name: 'Buttercups', at, build(k) { flowers(k, { from: -46, to: 46, side: -1, tints: BUTTERCUPS, far: 24, count: 620 }); } })),
  ...banks(3600, 4320, 1),
  { name: 'Meadow boat', at: 3620, build(k) { jetty(k, 25, 1, TINT.blue); flowers(k, { from: -20, to: 48, side: 1, tints: LUPINS, spikes: true, far: 14 }); } },
  { name: 'Goose pond', at: 3700, clear: [[-9, 9, -21, -9]], build(k) { pond(k, 0, -14.5, 5); hedgerow(k, 14, 46, -17); bench(k, 14, 7.6, TINT.red); } },
  { name: 'Meadow hives', at: 3770, clear: [[-6, 16, -13, -7]], build(k) { beehives(k, 0, -10, 6); flowers(k, { from: -40, to: 45, side: 1, tints: DAISIES, far: 14 }); } },
  { name: 'Clover ponies', at: 3935, build(k) { flowers(k, { from: -20, to: 48, side: -1, tints: CLOVER, far: 22, count: 500 }); for (const [d, x] of [[10, -11], [15, -15]]) beast(k, k.ground(d, x, d), 1.15, { body: '#8d8487', head: '#a39a9b', legs: '#d8cfc8' }, { graze: d > 12, mane: '#4a4347' }); } },
  { name: 'Clover hay', at: 4040, clear: [[-40, 12, -36, -12]], build(k) { haycocks(k, { from: -36, to: 6, side: -1 }, 13); flowers(k, { from: -48, to: 48, side: -1, tints: CLOVER, far: 14 }); flowers(k, { from: -45, to: 45, side: 1, tints: BUTTERCUPS, far: 13 }); } },
  { name: 'Hedge and clover', at: 4200, build(k) { hedgerow(k, -35, 40, -14); flowers(k, { from: -48, to: 48, side: -1, tints: CLOVER, far: 13 }); jetty(k, 20, 1, TINT.lilac); } },

  field(4600, 1, ['#e58fc0', '#f2b3d6', '#cf74ae'], { near: 11, tall: 0.45 }),
  field(4745, -1, LAVENDER, { reach: 44, near: 9.5, far: 38, width: 2.2 }),
  { name: 'Terrace sheep', at: 4970, clear: [[-40, 45, -13, -11]], build(k) { wall(k, -36, 42, -12, 0.9); flock(k, 0, -15, 9); flowers(k, { from: -40, to: 48, side: -1, tints: POPPIES, far: 11, count: 290 }); } },
  { name: 'Churchyard daisies', at: 5060, build(k) { flowers(k, { from: -45, to: 45, side: 1, tints: DAISIES }); } },

  ...banks(5100, 6420, 1),
  { name: 'Kitchen crops', at: 5210, clear: [[-42, 42, -27, -8.5]], build(k) { cabbages(k, { from: -40, to: 40, side: -1 }); } },
  { name: 'Mill bank', at: 5160, build(k) { flowers(k, { from: -45, to: 45, side: 1, tints: LUPINS, spikes: true, far: 14 }); } },
  { name: 'Mill hives', at: 5320, clear: [[-8, 20, -13, -8]], build(k) { beehives(k, 0, -10, 7); hedgerow(k, -38, 40, -15); flowers(k, { from: -45, to: 45, side: -1, tints: LUPINS, spikes: true, far: 14 }); flowers(k, { from: -20, to: 48, side: 1, tints: BUTTERCUPS, far: 14 }); } },
  { name: 'Bank goats', at: 5410, build(k) { herd(k, 0, 8.5, 5, 24, 0.8, [{ body: '#fff5e4' }, { body: '#8d6a50', legs: '#3b3033' }]); } },
  ...[5530, 5700].map((at, i): Sight => ({ name: 'Barley and poppies', at, clear: [[-46, 40, -34, -14]], build(k) { haycocks(k, { from: -44, to: 38, side: -1 }, 16, 2); flowers(k, { from: -48, to: 48, side: -1, tints: i ? CORNFLOWERS : POPPIES, far: 15, count: 500 }); flowers(k, { from: -45, to: 45, side: 1, tints: i ? POPPIES : DAISIES, far: 14 }); } })),
  { name: 'Barley rolls', at: 5610, clear: [[-20, 22, -36, -14]], build(k) { for (const [d, x] of [[-16, -17], [-6, -24], [4, -16], [14, -22]]) hayRoll(k, k.ground(d, x, d * 0.05), 0, -0.1, 0); bench(k, 10, 7.6, TINT.sky); } },

  { name: 'Fen irises', at: 5850, build(k) { flowers(k, { from: -45, to: 45, side: -1, tints: IRISES, spikes: true, far: 18, count: 500 }); flowers(k, { from: -45, to: 0, side: 1, tints: LUPINS, spikes: true }); } },
  { name: 'Fen ponies', at: 6060, clear: [[-9, 9, -20, -8]], build(k) { pond(k, 0, -13.5, 4); herd(k, 24, -12, 5, 18, 1.25, [{ body: '#f3ece0' }, { body: '#cbb9a4' }], false); flowers(k, { from: -45, to: 45, side: -1, tints: IRISES, spikes: true, far: 16 }); } },
  { name: 'Fen flowers', at: 6130, build(k) { flowers(k, { from: -45, to: 45, side: 1, tints: IRISES, spikes: true, far: 14 }); jetty(k, 20, 1, TINT.leaf); } },
  { name: 'Loosestrife', at: 6290, build(k) { flowers(k, { from: -48, to: 48, side: -1, tints: ['#c04f9b', '#d977b4', '#ffd02e'], spikes: true, far: 18, count: 500 }); flowers(k, { from: -45, to: 45, side: 1, tints: DAISIES }); } },

  { name: 'Fair camp', at: 6640, clear: [[-6, 24, 9, 24]], build(k) { camp(k, 0, 13, 4); flowers(k, { from: -30, to: 48, side: 1, tints: DAISIES }); } },
  { name: 'Camper vans', at: 6722, clear: [[-6, 26, 8, 20]], build(k) { [TINT.sky, TINT.orange, TINT.lime].forEach((tint, i) => camper(k, i * 10, 12 + (i % 2) * 2, tint)); } },
  { name: 'Donkey rides', at: 6880, clear: [[-14, 14, 7.5, 16]], build(k) { fence(k, -12, 12, 8, TINT.plank); for (let i = 0; i < 4; i++) { const f = k.ground(-9 + i * 5, 11); beast(k, f, 1.05, { body: '#8d8487', head: '#a39a9b' }, { mane: '#4a4347' }); person(k, f, 0, 0, { top: TEAM[i], y: 0.95, scale: 0.65, cheer: i % 2 === 0 }); } } },
  { name: 'Green camp', at: 6965, clear: [[-8, 26, -22, -9]], build(k) { camp(k, 0, -12.5, 5); flowers(k, { from: -45, to: 45, side: -1, tints: CLOVER }); } },
  { name: 'Riders camp', at: 7070, clear: [[-8, 40, 8, 22]], build(k) { camp(k, 4, 12.5, 4); camper(k, 28, 13, TINT.pink); flowers(k, { from: -10, to: 48, side: 1, tints: BUTTERCUPS }); } },

  ...banks(7210, 8010, 1),
  field(7365, -1, FLAX, { reach: 44, near: 10 }),
  { name: 'Sunflower bank', at: 7270, build(k) { flowers(k, { from: -45, to: 45, side: 1, tints: POPPIES, far: 14 }); bench(k, 15, 7.6, TINT.lilac); } },
  { name: 'Balloon meadow', at: 7520, build(k) { flowers(k, { from: -48, to: 48, side: -1, tints: POPPIES, far: 24, count: 660 }); flowers(k, { from: -45, to: 45, side: 1, tints: DAISIES, far: 14 }); jetty(k, 0, 1, TINT.orange); } },
  { name: 'Kite meadow', at: 7680, build(k) { flock(k, 5, 8, 8); flowers(k, { from: -45, to: 45, side: 1, tints: BUTTERCUPS, far: 14 }); } },
  { name: 'Poppy downs', at: 7790, clear: [[-10, 46, -34, -13]], build(k) { haycocks(k, { from: -6, to: 42, side: -1 }, 15); flowers(k, { from: -48, to: 48, side: -1, tints: POPPIES, far: 22, count: 660 }); flowers(k, { from: -40, to: 45, side: 1, tints: CORNFLOWERS, far: 14 }); } },
  { name: 'Downs hedge', at: 7880, build(k) { hedgerow(k, -35, 35, -15); flowers(k, { from: -40, to: 40, side: -1, tints: DAISIES, far: 13 }); } },

  ...banks(8110, 8650, -1),
  { name: 'Orchard geese', at: 8220, clear: [[-9, 9, 8, 20]], build(k) { pond(k, 0, 13.5, 5); flowers(k, { from: -45, to: 45, side: 1, tints: DAISIES }); flowers(k, { from: -45, to: 45, side: -1, tints: LUPINS, spikes: true, far: 13 }); } },
  { name: 'Orchard bank', at: 8340, build(k) { flowers(k, { from: -45, to: 45, side: -1, tints: BUTTERCUPS, far: 13 }); jetty(k, 10, -1, TINT.blue); } },
  { name: 'Orchard hens', at: 8500, clear: [[-8, 22, 8, 16]], build(k) { hens(k, 0, 8.5, 11); beehives(k, 10, 11, 6); flowers(k, { from: -30, to: 48, side: 1, tints: CLOVER }); flowers(k, { from: -45, to: 45, side: -1, tints: DAISIES, far: 13 }); } },

  ...banks(8660, 9340, -1),
  { name: 'Rowing club', at: 8710, clear: [[-10, 34, 8, 22]], build(k) { boatRack(k, 0, 10.5, [TINT.red, TINT.brass, TINT.blue, TINT.milk]); camp(k, 16, 13, 3); } },
  { name: 'Regatta meadow', at: 8955, clear: [[-10, 14, 8, 16]], build(k) { [TINT.red, TINT.blue, TINT.brass].forEach((tint, i) => parasol(k, k.ground(-8 + i * 7, 10 + (i % 2) * 2.5), tint)); flowers(k, { from: -45, to: 40, side: 1, tints: DAISIES }); } },
  { name: 'Spectators', at: 9215, clear: [[-6, 40, 8, 20]], build(k) { camper(k, 0, 12, TINT.red); camper(k, 12, 13.5, TINT.sky); boatRack(k, 30, 10.5, [TINT.lilac, TINT.lime, TINT.orange]); flowers(k, { from: -30, to: 48, side: 1, tints: BUTTERCUPS }); } },
  { name: 'Regatta bank', at: 9290, build(k) { flowers(k, { from: -45, to: 45, side: -1, tints: LUPINS, spikes: true, near: 5.2, far: 10 }); flowers(k, { from: -20, to: 30, side: 1, tints: CORNFLOWERS }); } },

  { name: 'Garden rows', at: 9465, clear: [[-42, 42, 8.5, 28]], build(k) { cabbages(k, { from: -40, to: 40, side: 1 }, 10, 26); flowers(k, { from: -45, to: 45, side: -1, tints: POPPIES, near: 5.2, far: 10 }); bench(k, -20, -7.6, TINT.red); } },
  { name: 'Garden hens', at: 9550, clear: [[-10, 24, 8, 17]], build(k) { hens(k, 0, 8.5, 12); beehives(k, 9, 11, 6); flowers(k, { from: -20, to: 45, side: 1, tints: LUPINS, spikes: true }); flowers(k, { from: -45, to: 45, side: -1, tints: DAISIES, near: 5.2, far: 10 }); } },
  { name: 'Quay flowers', at: 9690, build(k) { flowers(k, { from: -45, to: 45, side: -1, tints: CLOVER, near: 5.2, far: 10 }); flowers(k, { from: -45, to: 45, side: 1, tints: BUTTERCUPS }); } },
  { name: 'Quay buttercups', at: 330, build(k) { flowers(k, { from: -45, to: 40, side: -1, tints: BUTTERCUPS, near: 5.2, far: 11 }); flowers(k, { from: -25, to: 30, side: 1, tints: LUPINS, spikes: true }); } },
  ...DRIFTS.map(([at, side, tints]): Sight => ({ name: 'Wild flowers', at, build(k) { flowers(k, { from: -42, to: 42, side, tints, spikes: tints === IRISES }); } })),
];
