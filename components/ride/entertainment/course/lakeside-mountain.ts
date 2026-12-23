import type { Sight } from './land';
import type { Kit } from './kit';
import { bunting, house, person } from './props';
import { diamond, flag, hue, open, pine, settle, shifted, triple, world } from './lakeside-parts';
import { bales, camper, fans, houseRow } from './lakeside-village';
import { cairn, crags, herd, orchard, snowfields, terraceWalls, waterfall } from './lakeside-nature';
import { balloon, cableCars, cowbell, eagle, gallerySpan, gondola, lodge, summitGate, tarn, windsock } from './lakeside-landmarks';

/** Painted wooden shields propped up beside the road. */
function shields(k: Kit, x: number) {
  for (let i = 0; i < 3; i++) {
    const f = k.ground((i - 1) * 5, x, 0.15), rim: Array<[number, number]> = [[-1.6, 4.2], [1.6, 4.2], [1.6, 2.2], [0.9, 1], [0, 0.4], [-0.9, 1], [-1.6, 2.2]];
    k.poly(f, hue.bark, rim.map(([u, y]) => [u * 1.1, (y - 2.3) * 1.08 + 2.3, 0] as const));
    k.poly(f, [hue.red, hue.petrol, hue.navy][i], rim.map(([u, y]) => [u, y, 0.06] as const));
    if (i === 0) { k.box(f, -0.4, 1.2, 0.1, 0.5, 3, 0.04, hue.cream); k.box(f, 0, 2.7, 0.1, 3.1, 0.5, 0.04, hue.cream); }
    if (i === 1) k.poly(f, hue.gold, [[0, 0.9, 0.12], [1.2, 2.5, 0.12], [0, 4, 0.12], [-1.2, 2.5, 0.12]]);
    if (i === 2) for (const u of [-0.7, 0.4]) k.poly(f, hue.cream, [[u - 0.4, 1.5, 0.12], [u, 1.5, 0.12], [u + 0.7, 2.6, 0.12], [u, 3.7, 0.12], [u - 0.4, 3.7, 0.12], [u + 0.3, 2.6, 0.12]]);
    for (const u of [-0.9, 0.9]) k.beam(f, [u, -0.4, -1.6], [u * 0.8, 3.6, -0.1], 0.16, hue.wood);
  }
}

/** Low arrow boards on the outside of a bend. */
function chevrons(k: Kit, x: number, count = 3) {
  for (let i = 0; i < count; i++) {
    const f = k.ground((i - 1) * 4, x), way = -1;
    k.beam(f, [0, -0.4, -0.05], [0, 1, -0.05], 0.12, hue.wood);
    k.box(f, 0, 0.7, 0, 1.4, 1.4, 0.08, hue.navy);
    k.poly(f, hue.gold, [[0.35 * -way, 0.85, 0.06], [0.05 * -way, 0.85, 0.06], [0.45 * way, 1.4, 0.06], [0.05 * -way, 1.95, 0.06], [0.35 * -way, 1.95, 0.06], [0.1 * way, 1.4, 0.06]]);
  }
}

/** Bunting on posts along one shoulder. */
function sideBunting(k: Kit, from: number, to: number, x: number, up = 3) {
  for (let d = from; d < to; d += 8) {
    const a = k.ground(d, x)(0, up, 0), b = k.ground(Math.min(to, d + 8), x)(0, up, 0);
    k.beam(world, [a.x, a.y - up - 0.4, a.z], triple(a), 0.09, hue.petrol);
    bunting(k, world, triple(a), triple(b), 0.5);
  }
}

/** The open shed where the apples are pressed. */
function ciderPress(k: Kit) {
  const f = k.ground(0, -15);
  for (const x of [-2.8, 2.8]) for (const z of [-2.8, 2.8]) k.box(f, x, -1.5, z, 0.3, 5, 0.3, hue.wood);
  k.box(f, 0, -1.5, 0, 6.4, 1.6, 6.4, hue.stone);
  k.roof(f, 0, 3.4, 0, 7, 2.2, 7, hue.red, hue.plank, 'z');
  for (const z of [-1.5, 1.5]) {
    const lying = shifted(f, 1, 1.3, z);
    k.pillar((u, y, v) => lying(y - 1, u, v), 0, 0, 0, 1, 2.2, '#a8703f', 1, 10);
    for (const y of [0.3, 1.1, 1.9]) k.pillar((u, up, v) => lying(up - 1, u, v), 0, y, 0, 1.05, 0.12, hue.cream, 1.05, 10, false);
  }
  for (let i = 0; i < 4; i++) { k.box(f, -2.3, 0.1, -2 + i * 1.3, 1, 0.6, 1, hue.plank); for (let j = 0; j < 4; j++) k.ball(f, -2.5 + (j % 2) * 0.4, 0.78, -2.2 + i * 1.3 + (j >> 1) * 0.4, 0.2, i % 2 ? hue.gold : hue.scarlet, 0.2, 5, 3); }
  for (let i = 0; i < 3; i++) person(k, k.ground(-6 + i * 5, -10.5 + (i % 2)), 0, 0, { top: [hue.scarlet, hue.gold, hue.petrol][i], cheer: true });
}

function rescueHut(k: Kit) {
  const f = k.ground(0, 17);
  house(k, f, { w: 5.4, depth: 6.4, h: 3.2, wall: hue.red, roof: hue.snow });
  k.box(f, 0, 3.7, 3.45, 1.5, 0.45, 0.1, hue.cream);
  k.box(f, 0, 3.2, 3.45, 0.45, 1.5, 0.1, hue.cream);
  for (const z of [-2, -1.6]) k.beam(f, [-3.6, 0, z], [-2.9, 3, z + 0.1], 0.16, hue.gold);
}

/** Red and cream poles joined by a rope, marking the winter route. */
function snowPoles(k: Kit, side: number, x: number, count = 5) {
  for (let i = 0; i < count; i++) {
    const f = k.ground((i - count / 2) * 7, side * x);
    for (let j = 0; j < 6; j++) k.pillar(f, 0, j * 0.55 - 0.4, 0, 0.11, 0.55, j % 2 ? hue.cream : hue.red, 0.11, 4, false);
    k.glow(() => k.ball(f, 0, 3.05, 0, 0.18, hue.light, 0.18, 6, 3));
    if (i) k.beam(world, triple(f(0, 2.2, 0)), triple(k.ground((i - 1 - count / 2) * 7, side * x)(0, 2.2, 0)), 0.05, hue.bark);
  }
}

const gallery = (at: number, more: Partial<Parameters<typeof gallerySpan>[3]> & { extra?: (k: Kit) => void } = {}): Sight => ({
  name: `Snow gallery ${at}`, at, clear: [[-26, 26, -13, 30]],
  build(k) { gallerySpan(k, -20, 20, more); more.extra?.(k); },
});

export const mountainSights: Sight[] = [
  { name: 'Terrace farms', at: 4470, clear: [open(-1, 24, 36)], build: (k) => { houseRow(k, { count: 3, x: -27, first: 0, small: true }); terraceWalls(k, { side: -1, from: -26, to: 26, x: 19 }); bales(k, 0, -14, 5); fans(k, { count: 4, side: -1, along: -16 }); } },
  { name: 'Apple harvest', at: 4560, clear: [open(1, 16, 24)], build: (k) => { orchard(k, { along: 0, x: 12.5 }); fans(k, { count: 6, side: 1, along: -8 }); } },
  { name: 'Red camper', at: 4660, clear: [open(-1, 9, 21)], build: (k) => { camper(k, k.ground(0, -15.5, 0.4), { stripe: hue.red, body: '#ffdfae' }); fans(k, { count: 5, side: -1, along: -8 }); } },
  { name: 'Painted shields', at: 4770, clear: [open(1, 12, 20)], build: (k) => { shields(k, 13.5); fans(k, { count: 8, side: 1, along: -2 }); } },
  { name: 'Hay terrace', at: 4880, clear: [open(-1, 20, 38)], build: (k) => { houseRow(k, { count: 3, x: -31, first: 2, small: true }); bales(k, 0, -15, 7); terraceWalls(k, { side: -1, from: -22, to: 22, x: 13, h: 0.9 }); fans(k, { count: 4, side: -1, along: 6 }); } },
  { name: 'Two campers', at: 4980, clear: [open(1, 16, 22)], build: (k) => { camper(k, k.ground(-9, 14.5, -0.3), { stripe: hue.ochre, kayak: hue.petrol }); camper(k, k.ground(9, 15.5, -0.4), { stripe: hue.petrol }); fans(k, { count: 9, side: 1 }); sideBunting(k, -14, 10, 7.6); } },
  { name: 'Cider press', at: 5090, clear: [open(-1, 9, 20)], build: ciderPress },
  { name: 'Brass bell bend', at: 5190, clear: [[-20, 16, -14, 14]], build: (k) => { fans(k, { count: 8, side: -1, along: -4 }); fans(k, { count: 8, side: 1, along: 5 }); chevrons(k, 10); } },
  { name: 'Goats and their audience', at: 5300, clear: [open(1, 10, 28)], build: (k) => { herd(k, { kind: 'goat', count: 5, x: 13 }); fans(k, { count: 5, side: 1, along: -8 }); } },
  { name: 'Cable cars over the road', at: 5420, clear: [[-30, 20, -55, 55]], build: (k) => { cableCars(k); fans(k, { count: 5, side: -1, along: -14 }); } },
  { name: 'Houses under the lift', at: 5510, clear: [open(-1, 22, 36)], build: (k) => { houseRow(k, { count: 3, x: -30, first: 0, small: true }); terraceWalls(k, { side: -1, from: -22, to: 22, x: 19, h: 1 }); [-10, 0, 10].forEach((d, i) => flag(k, k.ground(d, -7.5), 0, 0, { race: i % 2 === 0 })); } },
  { name: 'Kayaks on the pass', at: 5610, clear: [open(1, 12, 21)], build: (k) => { camper(k, k.ground(4, 15, -0.4), { stripe: hue.petrol, kayak: hue.gold }); fans(k, { count: 11, side: 1, along: -3 }); } },
  { name: 'Goats by the cairn', at: 5710, clear: [open(-1, 11, 24)], build: (k) => { herd(k, { kind: 'goat', count: 3, x: -12.5, along: -4 }); cairn(k, k.ground(7, -12.5), 1.2); snowfields(k, { side: -1, from: -14, to: 14, near: 18, far: 24, count: 3 }); } },
  { name: 'Corridor of flags', at: 5800, clear: [[-26, 20, -14, 14]], build: (k) => { fans(k, { count: 10, side: -1 }); fans(k, { count: 10, side: 1, along: 3 }); sideBunting(k, -16, 16, 7.8); sideBunting(k, -16, 16, -7.8); } },
  { name: 'Rescue hut', at: 5890, clear: [open(1, 14, 26)], build: (k) => { rescueHut(k); snowfields(k, { side: 1, from: -20, to: 20, near: 11, far: 30, count: 6 }); snowPoles(k, -1, 8.5, 4); } },
  { name: 'Party camper', at: 5980, clear: [open(-1, 12, 21)], build: (k) => { camper(k, k.ground(4, -15, 0.4), { stripe: hue.scarlet, body: '#fff6e2' }); fans(k, { count: 12, side: -1, along: -3 }); snowfields(k, { side: 1, from: -20, to: 20, near: 12, far: 34, count: 5 }); } },
  { name: 'The great cowbell', at: 6060, clear: [open(1, 7, 20, 22)], build: (k) => { cowbell(k, k.ground(0, 13.8)); fans(k, { count: 5, side: 1, along: -9 }); } },
  { name: 'Final crowd', at: 6130, clear: [[-28, 24, -14, 14]], build: (k) => { fans(k, { count: 13, side: -1, along: -3 }); fans(k, { count: 13, side: 1, along: 3 }); sideBunting(k, -18, 18, -7.9); } },
  { name: 'Summit gate', at: 6200, clear: [[-40, 14, -14, 14]], build: (k) => { summitGate(k); fans(k, { count: 9, side: -1, along: -14 }); fans(k, { count: 9, side: 1, along: -13 }); } },
  {
    name: 'Alpine lodge', at: 6240, clear: [open(1, 22, 36, 45)],
    build(k) {
      lodge(k, k.ground(0, 24, -0.2));
      const plinth = k.ground(15, 14.5);
      k.box(plinth, 0, -1.5, 0, 5, 1.9, 4.4, hue.wood);
      gondola(k, shifted(plinth, 0, 0.4, 0), hue.scarlet);
      snowfields(k, { side: -1, from: -26, to: 26, near: 9, far: 30, count: 6 });
    },
  },
  { name: 'The tarn', at: 6340, clear: [open(-1, 24, 60, 30)], build: (k) => { tarn(k, -26); snowfields(k, { side: -1, from: -22, to: 26, near: 48, far: 62, count: 5 }); snowfields(k, { side: 1, from: -30, to: 30, near: 10, far: 40, count: 9 }); } },
  { name: 'High cairn', at: 6450, clear: [open(1, 12, 20)], build: (k) => { const f = k.ground(0, 12.5); cairn(k, f, 1.4); pine(k, k.ground(8, 15), 0, 0, 4, { snow: true }); bunting(k, f, [1, 4.4, -1.4], [1, 2, -9], 0.5); snowfields(k, { side: 1, from: -24, to: 24, near: 12, far: 40, count: 7 }); snowfields(k, { side: -1, from: -30, to: 30, near: 9, far: 34, count: 8 }); } },
  { name: 'White goats', at: 6560, clear: [open(-1, 10, 24)], build: (k) => { herd(k, { kind: 'goat', count: 5, x: -13, fawns: 2 }); snowfields(k, { side: -1, from: -40, to: 40, near: 18, far: 44, count: 8 }); snowfields(k, { side: 1, from: -40, to: 40, near: 9, far: 44, count: 10 }); } },
  {
    name: 'Red refuge', at: 6680, clear: [open(1, 13, 28)],
    build(k) {
      house(k, k.ground(0, 19, -0.2), { w: 7, depth: 7, h: 5.8, wall: hue.red, roof: hue.snow });
      snowPoles(k, 1, 9.5);
      for (const along of [-10, -8.5]) { const f = k.ground(along, 11.5); person(k, f, 0, 0, { top: hue.petrol, cheer: along < -9 }); k.box(f, 0.28, 0.9, 0, 0.3, 0.65, 0.4, hue.gold); }
      snowfields(k, { side: 1, from: -36, to: 36, near: 13, far: 44, count: 8 });
      snowfields(k, { side: -1, from: -36, to: 36, near: 12, far: 40, count: 6 });
    },
  },
  { name: 'Eagle over the drop', at: 6790, clear: [open(-1, 14, 40, 30)], build: (k) => { eagle(k, -24, 11); snowfields(k, { side: 1, from: -30, to: 30, near: 14, far: 36, count: 5 }); snowPoles(k, 1, 8.5, 4); } },
  { name: 'Slate spires', at: 6910, clear: [open(1, 16, 26)], build: (k) => { crags(k, { side: 1, from: -16, to: 18, x: 14, low: 7, high: 14 }); snowPoles(k, -1, 9, 5); snowfields(k, { side: 1, from: -24, to: 24, near: 22, far: 40, count: 4 }); } },
  {
    name: 'Avalanche fences', at: 7010, clear: [open(-1, 14, 26)],
    build(k) {
      for (let i = 0; i < 4; i++) {
        const f = k.ground(-14 + i * 8, -12.5 - (i % 2) * 3, 0.1);
        for (const u of [-2.2, 0, 2.2]) { k.beam(f, [u, -0.8, 0.9], [u, 2.4, -0.5], 0.18, hue.bark); k.beam(f, [u, -0.8, -1.2], [u, 2, -0.3], 0.14, hue.wood); }
        for (let j = 0; j < 5; j++) k.beam(f, [-2.7, 0.3 + j * 0.47, 0.5 - j * 0.2], [2.7, 0.3 + j * 0.47, 0.5 - j * 0.2], 0.2, j % 2 ? hue.plank : hue.wood);
      }
      snowPoles(k, 1, 7.5, 4);
    },
  },
  gallery(7080, { near: true }),
  gallery(7120),
  gallery(7160, { extra: (k) => balloon(k, { x: -56, up: 1, along: 26, scale: 0.85, a: hue.gold, b: hue.scarlet, mark: hue.petrol }) }),
  gallery(7200),
  gallery(7240, { far: true }),
  { name: 'Windsock spur', at: 7320, clear: [open(-1, 12, 26, 20)], build: (k) => { windsock(k, 0, -13.5); cairn(k, k.ground(-9, -11)); } },
  { name: 'Narrow veil', at: 7440, clear: [open(1, 7, 30, 25)], build: (k) => waterfall(k, { side: 1, width: 4.5, streaks: 1 }) },
  {
    name: 'Timber lookout', at: 7550, clear: [open(-1, 8, 22, 20)],
    build(k) {
      const f = k.ground(0, -15), foot = settle(k, f, 0, -17) - 2;
      for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) k.beam(f, [x * 1.4, foot, z * 1.4], [x, 4.6, z], 0.3, hue.wood);
      for (const v of [-1, 1]) k.beam(f, [v * 2.2, 0.6, 2.1], [-v * 1.9, 4.4, 1.9], 0.16, hue.plank);
      k.box(f, 0, 4.6, 0, 6, 0.25, 6, hue.plank);
      for (const v of [-1, 1]) for (const y of [5.3, 5.8]) { k.beam(f, [-3, y, v * 3], [3, y, v * 3], 0.12, hue.cream); k.beam(f, [v * 3, y, -3], [v * 3, y, 3], 0.12, hue.cream); }
      for (const x of [-2.9, 0, 2.9]) for (const z of [-2.9, 2.9]) k.box(f, x, 4.8, z, 0.14, 1.1, 0.14, hue.cream);
      k.box(f, 0.6, 4.85, -0.6, 3, 2.3, 3, '#8f5233');
      k.roof(f, 0.6, 7.1, -0.6, 4.4, 1.7, 4.4, hue.scarlet, '#8f5233', 'z');
      person(k, f, -2, 1.8, { top: hue.gold, y: 4.85, cheer: true });
      diamond(k, f, 0.6, 5.2, 1, 1.4, 1.4);
    },
  },
];
