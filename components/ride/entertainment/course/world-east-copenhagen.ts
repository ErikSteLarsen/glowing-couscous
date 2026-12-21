import type { Frame, Kit, Shapes } from './kit';
import type { Sight } from './land';
import {
  beside, bicycle, bollard, cafeTable, cue, deckhouse, farQuay, floating, hull, moored, panel, parasol, passerby, paving, pick,
  planter, plant, roadWall, sash, shift, streetLamp, terrace, townHouse, type TownHouse,
} from './world-east-parts';

const OCHRE = '#d79a3c', OXBLOOD = '#9c3f34', CHALK = '#e6dccb', BLUE = '#5f86a0', RUST = '#c4693f', SAGE = '#8b9b7c', ROSE = '#c98a78';
const TILES = '#8e4a3c', SLATE = '#4b5563';
const COBBLES = ['#8d8486', '#837b80'] as const;
const GRANITE = '#8f8a8c';
/** The houses line the left pavement; the canal lies beyond the right one. */
const HOUSE_LINE = -13, QUAY_EDGE = 7.6, BERTH = 19;

const quayHouses: Array<Omit<TownHouse, 'width' | 'floors'>> = [
  { wall: OCHRE, roof: TILES, ground: 'shop', accent: '#2f5a52' },
  { wall: OXBLOOD, roof: SLATE, ground: 'door', accent: '#273c49' },
  { wall: CHALK, roof: TILES, ground: 'shop', accent: '#8a3d33', top: 'mansard' },
  { wall: BLUE, roof: TILES, ground: 'door', accent: '#e2c078' },
  { wall: RUST, roof: SLATE, ground: 'shop', accent: '#34495a' },
  { wall: SAGE, roof: TILES, ground: 'door', accent: '#5b3a34', top: 'gable' },
  { wall: ROSE, roof: SLATE, ground: 'shop', accent: '#33463f' },
];
const farHouses = quayHouses.map((house) => ({ ...house, ground: 'door' as const, depth: 8 }));

/** Pavement, moorings and lamps on both sides, and the lit street across the canal. */
function quayside(k: Kit, houses = true) {
  paving(k, { from: -50, to: 50, far: 13.4, side: -1, tints: COBBLES });
  paving(k, { from: -50, to: 50, far: QUAY_EDGE, side: 1, tints: COBBLES, edge: GRANITE, drop: 6 });
  for (let d = -44; d < 50; d += 11) bollard(k, beside(k, d, QUAY_EDGE - 1.1));
  for (let d = -36; d < 50; d += 25) {
    streetLamp(k, beside(k, d, -5.4));
    streetLamp(k, beside(k, d + 12, QUAY_EDGE - 0.7));
  }
  farQuay(k, { from: -50, to: 50, x: 57, depth: 12, up: -3, tint: '#77727a', top: '#8a8286' });
  terrace(k, { from: -50, to: 50, x: 64, styles: farHouses, width: [6.5, 9.5], floors: [3, 5], up: -3 });
  if (houses) terrace(k, { from: -50, to: 50, x: HOUSE_LINE, styles: quayHouses, width: [6.5, 9], floors: [4, 5] });
}
function terraceCafe(k: Kit, along: number, count: number, canvas: string) {
  for (let i = 0; i < count; i++) {
    const f = beside(k, along + i * 3.6, -10.3 - (i % 2) * 0.5, 0, 0.1);
    parasol(k, f, canvas);
    cafeTable(k, shift(f, 0.2, 0, 0));
    if (i % 2) passerby(k, shift(f, -0.5, 0, 1.6));
  }
  for (const d of [along - 2.2, along + count * 3.6 - 1.4]) planter(k, beside(k, d, -9.6, 0, 0.1), '#5d5a58', ['#40684f', '#5b7d50', '#b8553c'], 0.9);
}
function bicycleRack(k: Kit, along: number, x: number, count = 6) {
  for (let i = 0; i < count; i++) bicycle(k, beside(k, along + i * 0.75, x, 1.45, 0.1), pick(k, ['#2f5d62', '#c4513a', '#e3d9c4', '#30414f', '#c99a3e']));
}
function strollers(k: Kit, from: number, to: number, count: number) {
  for (let i = 0; i < count; i++) {
    const left = k.random() < 0.6;
    passerby(k, beside(k, from + k.random() * (to - from), left ? -6.6 - k.random() * 2.2 : 5.2 + k.random(), k.random() * 6, 0.1));
  }
}

type Rig = { tint: string; belt?: string; length: number; width: number; masts: ReadonlyArray<readonly [z: number, h: number]>; cabin?: string; canvas?: string };
/** A wooden sailing ship with gaffs, furled canvas, shrouds and a bowsprit. */
function woodenShip(k: Shapes, f: Frame, { tint, belt, length, width, masts, cabin = '#7a4b33', canvas = '#e9dcc0' }: Rig) {
  const spar = '#b9793f', rope = '#3a3536', deckHeight = 1.5;
  hull(k, f, { length, width, h: 1.7, tint, belt });
  k.beam(f, [0, 2.1, -length * 0.46], [0, 3.6, -length * 0.66], 0.22, spar, 0.12);
  deckhouse(k, f, { z: length * 0.27, y: deckHeight, w: width * 0.5, h: 1.3, length: length * 0.17, wall: cabin, roof: '#e4d8be', lit: true });
  k.box(f, 0, deckHeight, -length * 0.02, width * 0.4, 0.55, length * 0.12, cabin);
  for (const [z, h] of masts) {
    k.pillar(f, 0, 1.2, z, 0.19, h, spar, 0.09, 7);
    k.ball(f, 0, 1.3 + h, z, 0.16, '#e9c46a', 0.16, 6, 3);
    const reach = length * 0.27;
    k.beam(f, [0, 3.2, z], [0, 3.5, z + reach], 0.16, spar);
    // The sail is rolled along the boom and tied every metre or so.
    for (let i = 0; i < 6; i++) k.ball(f, 0, 3.65, z + 0.5 + (i * reach) / 6.5, 0.3, canvas, 0.24, 6, 3);
    k.beam(f, [0, h * 0.72, z], [0, h * 0.93, z + reach * 0.75], 0.12, spar);
    for (const side of [-1, 1]) {
      const foot = (n: number) => [side * width * 0.48, 1.8, z - 0.7 + n * 0.75] as const, top = [0, h * 0.86, z] as const;
      for (let n = 0; n < 3; n++) k.beam(f, foot(n), top, 0.035, rope);
      for (let step = 1; step < 7; step++) {
        const t = step / 8, [a, b] = [foot(0), foot(2)].map((p) => p.map((v, i) => v + (top[i] - v) * t) as unknown as readonly [number, number, number]);
        k.beam(f, a, b, 0.03, rope);
      }
    }
    k.beam(f, [0, h, z], [0, 3.55, -length * 0.65], 0.04, rope);
    k.beam(f, [0, h, z], [0, 2, length * 0.47], 0.04, rope);
  }
}
/** A low open canal boat with rows of seats under a glass screen. */
function canalBoat(k: Shapes, f: Frame) {
  hull(k, f, { length: 17, width: 4, h: 0.95, tint: '#27495a', rim: '#e9ddc6' });
  for (let i = 0; i < 9; i++) for (const side of [-1, 1]) {
    k.box(f, side * 0.95, 0.85, -3.8 + i * 1.15, 1.3, 0.35, 0.5, '#b5683f');
    k.box(f, side * 0.95, 1.15, -3.55 + i * 1.15, 1.3, 0.5, 0.1, '#c98a58');
  }
  for (const side of [-1, 0, 1]) k.poly(f, '#8fb0bb', [[side * 1.1 - 0.5, 1, -4.9 + Math.abs(side) * 0.6], [side * 1.1 + 0.5, 1, -4.9 + Math.abs(side) * 0.6], [side * 0.9 + 0.45, 1.9, -4.4 + Math.abs(side) * 0.6], [side * 0.9 - 0.45, 1.9, -4.4 + Math.abs(side) * 0.6]]);
  k.glow(() => k.ball(f, 0, 1.45, -7.4, 0.13, '#ffe3a8', 0.13, 6, 4));
}
function fishingBoat(k: Shapes, f: Frame) {
  hull(k, f, { length: 13, width: 4.2, h: 1.7, tint: '#3f7189', belt: '#a84a38' });
  deckhouse(k, f, { z: 2.4, y: 1.5, w: 2.4, h: 2.2, length: 3, wall: '#e9e0cc', roof: '#3f7189', lit: true });
  k.pillar(f, 0, 1.4, -1.2, 0.12, 6, '#d6a154', 0.08, 6);
  k.beam(f, [0, 2.6, -1.2], [0, 6, 2.6], 0.12, '#d6a154');
  for (const z of [-6, 5.8]) k.beam(f, [0, 7.2, -1.2], [0, 2.1, z], 0.04, '#33383d');
  for (let i = 0; i < 8; i++) k.beam(f, [-1, 2, -2.8 + 0.6 * Math.cos(i * 0.8)], [1, 2 + 0.6 * Math.sin(i * 0.8), -2.8], 0.5, i % 2 ? '#5f7f6c' : '#4c6b5b');
  for (let i = 0; i < 5; i++) k.ball(f, -1.2 + (i % 2) * 0.6, 1.8, 4.6 + (i % 3) * 0.35, 0.27, '#d99443', 0.27, 6, 4);
}

function nyhavnRow(k: Kit) {
  const fronts: TownHouse[] = [
    { width: 7.6, floors: 4, wall: OCHRE, roof: TILES, ground: 'shop', accent: '#8d3a30' },
    { width: 6.2, floors: 5, wall: OXBLOOD, roof: SLATE, ground: 'shop', accent: '#27404a' },
    { width: 6.6, floors: 4, wall: BLUE, roof: TILES, ground: 'door', accent: '#efe6d6' },
    { width: 8, floors: 4, wall: CHALK, roof: TILES, ground: 'shop', accent: '#2f5148', top: 'gable' },
    { width: 6.4, floors: 5, wall: RUST, roof: TILES, ground: 'shop', accent: '#33475a' },
    { width: 7.4, floors: 4, wall: '#e2b45a', roof: SLATE, ground: 'door', accent: '#5b3a34', top: 'stepped' },
    { width: 6, floors: 5, wall: '#7f9db0', roof: TILES, ground: 'shop', accent: '#9c3f34' },
    { width: 7.8, floors: 3, wall: OXBLOOD, roof: TILES, ground: 'shop', accent: '#e0b566' },
    { width: 7, floors: 4, wall: OCHRE, roof: SLATE, ground: 'door', accent: '#31564e' },
  ];
  let d = -31.5;
  for (const front of fronts) {
    townHouse(k, beside(k, d + front.width / 2, HOUSE_LINE, 0, 0.1), front);
    d += front.width;
  }
  terrace(k, { from: -50, to: -31.5, x: HOUSE_LINE, styles: quayHouses.slice(2), width: [6, 7.5], floors: [4, 4] });
  terrace(k, { from: 31.5, to: 50, x: HOUSE_LINE, styles: quayHouses.slice(1), width: [6, 7.5], floors: [4, 5] });
}
function warehouse(k: Kit, f: Frame) {
  const brick = '#a5563f', oak = '#5c4338', front = roadWall(f, 0);
  k.box(f, 4.5, -3, 0, 9, 13, 12, brick);
  k.roof(f, 4.5, 10, 0, 9.4, 7, 12, TILES, brick, 'x');
  for (let floor = 0; floor < 4; floor++) {
    const y = 0.2 + floor * 3;
    panel(k, front, 0, y, 2.1, 2.4, '#e4d8be', 0.05);
    for (const side of [-1, 1]) {
      panel(k, front, side * 0.46, y + 0.1, 0.86, 2.2, oak, 0.1);
      for (const u of [2.4, 4.4]) sash(k, front, side * u, y + 0.6, 0.95, 1.4, k.random() < 0.3, { arched: true });
    }
  }
  sash(k, front, 0, 12.6, 1.1, 1.5, true, { arched: true });
  k.beam(f, [0.4, 15.4, 0], [-1.9, 15.4, 0], 0.28, oak);
  k.beam(f, [-1.7, 15.3, 0], [-1.7, 9.4, 0], 0.06, '#2c3036');
  k.box(f, -1.7, 8.5, 0, 0.9, 0.9, 0.9, '#b98352');
}
function flowerStall(k: Kit, along: number, x: number) {
  const f = beside(k, along, x, 0, 0.1);
  for (const z of [-3.2, 3.2]) for (const u of [-1.3, 1.3]) k.beam(f, [u, 0, z], [u, 2.5, z], 0.09, '#6b4a38');
  k.roof(f, 0, 2.5, 0, 3.4, 1, 7.2, '#efe2c8', '#dccbaa', 'z');
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    const [u, y, z] = [-1.2 + row * 0.8, row * 0.32, -2.9 + i * 0.72], bloom = pick(k, ['#f3ead8', '#c4603f', '#e6b65a', '#a8484f']);
    k.pillar(f, u, y, z, 0.17, 0.38, '#a9b3b6', 0.23, 7);
    for (let n = 0; n < 4; n++) k.ball(f, u + (k.random() - 0.5) * 0.36, y + 0.6 + k.random() * 0.2, z + (k.random() - 0.5) * 0.36, 0.15, n ? bloom : '#4b7350', 0.15, 5, 3);
  }
  passerby(k, shift(f, 1.8, 0, 1), '#3f5e52');
}

export const copenhagen: Sight[] = [
  { name: 'Copenhagen quay', at: 4550, build(k) {
    quayside(k, false);
    const styles = quayHouses.map((house) => ({ ...house, lit: 0.4 }));
    terrace(k, { from: -28, to: 50, x: HOUSE_LINE, styles, width: [7, 9.5], floors: [3, 4] });
    bicycleRack(k, 24, -11.6);
    terraceCafe(k, 4, 3, '#d8a04c');
    strollers(k, -20, 48, 6);
    moored(k, floating(k, 6, BERTH), (s, o) => woodenShip(s, o, { tint: '#2f5660', length: 15, width: 4.2, masts: [[-1, 11]] }));
    moored(k, floating(k, 32, BERTH), (s, o) => fishingBoat(s, o), 2);
  } },
  { name: 'Canal boat', at: 4650, build(k) {
    quayside(k);
    strollers(k, -45, 48, 9);
    k.moving(floating(k, 0, 33), canalBoat, (object, _seconds, gap) => { object.position.z = 14 - 14 * cue(gap); });
    moored(k, floating(k, -28, BERTH), (s, o) => woodenShip(s, o, { tint: '#8c3f35', belt: '#ecdfc6', length: 14, width: 4, masts: [[-1.5, 10]] }));
    moored(k, floating(k, 38, BERTH), (s, o) => woodenShip(s, o, { tint: '#33434c', length: 17, width: 4.4, masts: [[-4, 11], [3, 9]] }), 1);
    terraceCafe(k, -34, 4, '#efe2c8');
    for (let i = 0; i < 4; i++) plant(k, -5 + i * 9, -8.8, 'oak', 5.2, 0.1);
    bicycleRack(k, 34, -11.6, 8);
  } },
  { name: 'Flower stall', at: 4750, build(k) {
    quayside(k);
    flowerStall(k, 6, -10.6);
    strollers(k, -45, 48, 10);
    terraceCafe(k, 22, 5, '#b65a42');
    moored(k, floating(k, -12, BERTH), (s, o) => woodenShip(s, o, { tint: '#d2a552', belt: '#7a3d33', length: 13, width: 3.8, masts: [[-1, 9.5]] }), 3);
    moored(k, floating(k, 14, BERTH), (s, o) => fishingBoat(s, o), 1);
    bicycleRack(k, -30, -11.6, 7);
  } },
  { name: 'Schooner', at: 4850, build(k) {
    quayside(k);
    moored(k, floating(k, 16, BERTH), (s, o) => woodenShip(s, o, { tint: '#262b30', belt: '#a84a38', length: 24, width: 5.4, masts: [[-5.5, 17], [3.2, 14.5]] }));
    moored(k, floating(k, -14, BERTH), (s, o) => woodenShip(s, o, { tint: '#4c7a72', length: 14, width: 4, masts: [[-1, 10.5]] }), 2);
    terraceCafe(k, -20, 5, '#e6c06a');
    strollers(k, -45, 48, 11);
    bicycleRack(k, 30, -11.6, 9);
  } },
  { name: 'Nyhavn', at: 4950, build(k) {
    quayside(k, false);
    nyhavnRow(k);
    terraceCafe(k, -26, 5, '#efe2c8');
    terraceCafe(k, 2, 6, '#b04f3c');
    strollers(k, -45, 48, 14);
    moored(k, floating(k, 0, BERTH), (s, o) => woodenShip(s, o, { tint: '#efe3cb', belt: '#2f5a6b', length: 16, width: 4.6, masts: [[-1.5, 14]], cabin: '#a8683c' }), 1);
    moored(k, floating(k, 27, BERTH), (s, o) => woodenShip(s, o, { tint: '#2d5148', belt: '#d8b25c', length: 18, width: 4.6, masts: [[-4, 14], [3, 11.5]] }), 2);
    moored(k, floating(k, -28, BERTH), (s, o) => woodenShip(s, o, { tint: '#8f3b33', belt: '#ecdfc6', length: 15, width: 4.2, masts: [[-1, 12]] }), 3);
  } },
  { name: 'Timber landing', at: 5050, build(k) {
    quayside(k);
    const f = floating(k, 4, 11.4, 0, 1.4);
    for (let i = 0; i < 16; i++) k.box(f, 0, 0, -4 + i * 0.52, 6, 0.14, 0.48, i % 3 ? '#a77c56' : '#916a4a');
    for (const u of [-2.7, 2.7]) for (const z of [-3.8, 0, 3.8]) k.pillar(f, u, -4, z, 0.2, 5.1, '#5c463a', 0.18, 7);
    for (const u of [-0.25, 0.25]) k.beam(f, [u - 2.9, 3.6, -2], [u - 2.9, -0.2, -2], 0.07, '#39434a');
    for (let i = 0; i < 9; i++) {
      const ring = (n: number) => [2.75, 1.2 + 0.4 * Math.sin(n * 0.7), 1.9 + 0.4 * Math.cos(n * 0.7)] as const;
      k.beam(f, ring(i), ring(i + 1), 0.13, i % 3 ? '#f0e4cc' : '#c0503a');
    }
    moored(k, floating(k, 28, BERTH), (s, o) => woodenShip(s, o, { tint: '#54748a', length: 14, width: 4, masts: [[-1, 11]] }));
    moored(k, floating(k, -24, BERTH), (s, o) => fishingBoat(s, o), 2);
    terraceCafe(k, 12, 4, '#4f7480');
    strollers(k, -45, 48, 8);
  } },
  { name: 'Café terrace', at: 5150, build(k) {
    quayside(k);
    terraceCafe(k, -8, 7, '#d8a04c');
    for (const d of [-11, 19]) {
      const f = beside(k, d, -10.4, 0, 0.1);
      k.box(f, 0, 0, 0, 2.6, 0.7, 0.1, '#6b4a38');
      k.box(f, 0, 0.7, 0, 2.6, 0.7, 0.05, '#8fa9ae');
    }
    strollers(k, -45, 48, 9);
    bicycleRack(k, 30, -11.6, 8);
    moored(k, floating(k, 10, BERTH), (s, o) => woodenShip(s, o, { tint: '#a35a37', length: 15, width: 4.2, masts: [[-1, 11]] }));
  } },
  { name: 'Fishing boat', at: 5250, build(k) {
    quayside(k);
    moored(k, floating(k, 8, BERTH), (s, o) => fishingBoat(s, o));
    moored(k, floating(k, -20, BERTH), (s, o) => woodenShip(s, o, { tint: '#2b333a', belt: '#c89a4c', length: 16, width: 4.4, masts: [[-1, 12]] }), 1);
    // Nets and crates drying on the quay.
    for (let i = 0; i < 9; i++) k.box(beside(k, 2 + (i % 5) * 1.1, 5.9 + (i % 2) * 0.8, k.random() * 0.3, 0.1 + Math.floor(i / 5) * 0.5), 0, 0, 0, 0.9, 0.48, 0.7, i % 2 ? '#4a7688' : '#c07a45');
    strollers(k, -45, 48, 7);
  } },
  { name: 'Old warehouse', at: 5350, build(k) {
    paving(k, { from: -50, to: 28, far: 13.4, side: -1, tints: COBBLES });
    paving(k, { from: -50, to: 28, far: QUAY_EDGE, side: 1, tints: COBBLES, edge: GRANITE });
    terrace(k, { from: -50, to: -12, x: HOUSE_LINE, styles: quayHouses, width: [7, 9], floors: [3, 4] });
    warehouse(k, beside(k, -5, HOUSE_LINE, 0, 0.1));
    warehouse(k, beside(k, 8, HOUSE_LINE, 0, 0.1));
    for (let i = 0; i < 7; i++) k.pillar(beside(k, -8 + i * 1.3, -11 + (i % 2) * 0.9, 0, 0.1), 0, 0, 0, 0.42, 1.1, i % 3 ? '#8a5d3f' : '#a87448', 0.42, 9);
    streetLamp(k, beside(k, -30, -5.4));
    streetLamp(k, beside(k, 12, -5.4));
    for (let d = -44; d < 28; d += 11) bollard(k, beside(k, d, QUAY_EDGE - 1.1));
    moored(k, floating(k, -18, BERTH), (s, o) => woodenShip(s, o, { tint: '#8c3f35', length: 15, width: 4.2, masts: [[-1, 12]] }));
    strollers(k, -45, 25, 6);
  } },
];
