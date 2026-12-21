import type { Sight } from './land';
import type { Kit } from './kit';
import { bunting, person } from './props';
import { flag, hue, open } from './lakeside-parts';
import { barn, bales, camper, church, fans, fence, fishRacks, houseRow, jetty, mill, raceGate, rowBoat, stalls, streetBunting } from './lakeside-village';
import { camp, cairn, crags, fallenBirch, geese, gulls, herd, hide, kayakRack, maypole, sheep, sitting, skerry, spring, waterfall } from './lakeside-nature';
import { balloon, buoys, causewayTowers, hangingBridge, lighthouse, sail, viaductSpan, wake } from './lakeside-landmarks';

/** A tapered mast with signal pennants. */
function signalMast(k: Kit, along: number, x: number) {
  const f = k.ground(along, x);
  k.pillar(f, 0, -0.5, 0, 0.16, 9.5, hue.cream, 0.08, 6);
  k.beam(f, [-1.6, 6.6, 0], [1.6, 6.6, 0], 0.1, hue.cream);
  [hue.gold, hue.red, hue.gold].forEach((tint, i) => k.poly(f, tint, [[0, 8.8 - i * 0.9, 0], [0, 8.1 - i * 0.9, 0], [2, 8.4 - i * 0.9, 0.2]]));
  bunting(k, f, [0, 8.6, 0], [0, 0.6, 6], 0.4);
}

/** Two gabled boathouses standing on piles, with their doors to the lake. */
function boathouses(k: Kit) {
  for (const [along, tint] of [[-5, hue.red], [5, hue.cream]] as const) {
    const f = k.afloat(along, -30);
    for (const x of [-2.6, 0, 2.6]) for (const z of [-3, 0, 3]) k.pillar(f, x, -6, z, 0.25, 7, hue.bark, 0.25, 6);
    k.box(f, 0, 0.9, 0, 6.4, 0.3, 8, hue.plank);
    k.box(f, 0, 1.2, 0, 5.2, 3, 7, tint);
    k.roof(f, 0, 4.2, 0, 5.8, 2.6, 7.6, tint === hue.red ? hue.slate : hue.petrol, tint, 'z');
    k.box(f, 0, 1.2, 3.55, 2.8, 2.5, 0.08, tint === hue.red ? hue.cream : hue.red);
    k.box(f, 0, 1.2, 3.6, 2.3, 2.2, 0.08, '#2c2a35');
    k.glow(() => k.box(f, 0, 4.6, 3.6, 0.9, 0.9, 0.08, hue.light));
  }
  jetty(k, { along: 0, from: 13, to: 27, side: -1 });
}

/** A gold bicycle hung on a wall that faces the approaching rider. */
function hangingBicycle(k: Kit, along: number, x: number, up: number) {
  const f = k.ground(along, x, 0, up);
  for (const u of [-1.2, 1.2]) for (let i = 0; i < 12; i++) {
    const at = (n: number): [number, number, number] => [u + 0.85 * Math.cos((n * Math.PI) / 6), 0.85 * Math.sin((n * Math.PI) / 6), 0];
    k.beam(f, at(i), at(i + 1), 0.14, hue.gold);
    if (i % 3 === 0) k.beam(f, [u, 0, 0], at(i), 0.05, hue.cream);
  }
  for (const [a, b] of [[[-1.2, 0, 0], [-0.3, 0, 0]], [[-0.3, 0, 0], [-0.6, 1.1, 0]], [[-1.2, 0, 0], [-0.6, 1.1, 0]], [[-0.6, 1, 0], [0.8, 1.1, 0]], [[-0.3, 0, 0], [0.8, 1, 0]], [[0.75, 1.4, 0], [1.2, 0, 0]], [[0.75, 1.4, 0], [1.2, 1.5, 0]]] as const) k.beam(f, a, b, 0.13, hue.scarlet);
  k.box(f, -0.6, 1.1, 0, 0.55, 0.12, 0.2, hue.navy);
  k.beam(f, [0, 1.6, 0], [0, 3.2, -0.3], 0.07, hue.navy);
}

export const shoreSights: Sight[] = [
  { name: 'Lap gate', at: 0, clear: [[-35, 20, -16, 14]], build: (k) => raceGate(k, { label: 'Lap' }) },
  {
    name: 'Start street', at: 32, clear: [[-14, 14, -15, 12]],
    build(k) {
      streetBunting(k, 0, bunting);
      fans(k, { count: 6, side: -1, along: -6 });
      fans(k, { count: 6, side: 1, along: 8 });
      gulls(k, k.ground(10, -30, 0, 14), 7);
    },
  },
  {
    name: 'Clock church', at: 85, clear: [open(1, 14, 34, 35)],
    build(k) {
      church(k, k.ground(0, 23, -0.12));
      fence(k, { from: -14, to: 16, x: 11.5, picket: true });
    },
  },
  { name: 'Houses by the quay', at: 138, clear: [open(-1, 13, 26)], build: (k) => { houseRow(k, { count: 2, x: -14.5, first: 0 }); rowBoat(k, k.ground(-14, -10, 0.4), hue.petrol); } },
  { name: 'Quay row', at: 180, clear: [open(1, 20, 26)], build: (k) => { houseRow(k, { count: 3, x: 16.5, first: 1 }); fans(k, { count: 3, side: 1, along: -20 }); } },
  { name: 'Street market', at: 240, clear: [open(1, 24, 28), open(-1, 10, 60)], build: (k) => { houseRow(k, { count: 3, x: 19, first: 2 }); stalls(k, { count: 3, x: 11.5, along: -4 }); buoys(k, -32); } },
  {
    name: 'Red sail at the jetty', at: 355, clear: [open(-1, 16, 90, 40)],
    build(k) {
      jetty(k, { along: 0, from: 13, to: 34, side: -1, hut: hue.ochre });
      sail(k, { x: -43, along: 17, main: hue.petrol });
      rowBoat(k, k.afloat(-4, -26, 0.3), hue.red);
      person(k, k.afloat(0.6, -27), 0, 0, { top: hue.gold, y: 0.95 });
    },
  },
  { name: 'Cod racks', at: 485, clear: [open(1, 20, 27)], build: (k) => { houseRow(k, { count: 2, x: 19.5, first: 0, along: 10 }); fishRacks(k, -14, 12, 4); gulls(k, k.ground(-6, 15, 0, 11), 5, 6); } },
  { name: 'Skerry cottage', at: 545, clear: [open(-1, 10, 60, 25)], build: (k) => { skerry(k, 0, -44, { r: 8, pines: 3, hut: hue.red }); sail(k, { x: -34, along: -22, scale: 0.7, main: hue.gold }); } },
  { name: 'Twin boathouses', at: 620, clear: [open(-1, 14, 60, 35)], build: boathouses },
  { name: 'Net mender’s row', at: 680, clear: [open(1, 18, 27)], build: (k) => { houseRow(k, { count: 3, x: 17, first: 3 }); rowBoat(k, k.ground(-12, 10.5, 1.1), hue.scarlet); } },
  { name: 'Gold and red sails', at: 750, clear: [open(-1, 24, 92, 40)], build: (k) => { sail(k, { x: -37, along: -4, main: hue.gold, jib: hue.scarlet }); sail(k, { x: -62, along: 22, scale: 1.5 }); buoys(k, -26, 4); } },
  {
    name: 'Harbourmaster', at: 870, clear: [open(1, 14, 28)],
    build(k) {
      houseRow(k, { count: 1, x: 18, first: 2 });
      signalMast(k, -9, 11);
      jetty(k, { along: 4, from: 13, to: 25, side: -1 });
      fans(k, { count: 4, side: 1, along: -16 });
    },
  },
  {
    name: 'Lighthouse', at: 1000, clear: [open(-1, 20, 70, 60)],
    build(k) { lighthouse(k, k.afloat(0, -40), { h: 20 }); gulls(k, k.afloat(-4, -40, 0, 16), 7, 13); },
  },
  { name: 'Boat shed', at: 1060, clear: [open(1, 16, 30)], build: (k) => { barn(k, k.ground(0, 20, -0.1), hue.ochre); rowBoat(k, k.ground(-13, 11, 1.2), hue.petrol); rowBoat(k, k.ground(-16, 13.5, 0.7), hue.red); } },
  { name: 'Last buoys', at: 1130, clear: [open(-1, 12, 70, 30)], build: (k) => { sail(k, { x: -40, scale: 0.85, main: hue.petrol }); buoys(k, -28); } },
  { name: 'Deer in the ferns', at: 1260, clear: [open(1, 9, 20)], build: (k) => herd(k, { kind: 'deer', count: 3, x: 13 }) },
  { name: 'Forester’s fence', at: 1335, clear: [open(-1, 16, 15)], build: (k) => { fence(k, { from: -20, to: 20, x: -9.5, tint: '#8b5a3c' }); sheep(k, 0, -12, 6); } },
  { name: 'Bird hide', at: 1410, clear: [open(-1, 6, 21, 25)], build: (k) => { hide(k, k.ground(0, -16)); person(k, k.ground(-6, -9.8), 0, 0, { top: hue.petrol }); } },
  { name: 'Fallen birch', at: 1550, clear: [open(1, 7, 20)], build: (k) => { fallenBirch(k, k.ground(0, 12.5, 0.55)); } },
  { name: 'Fawn in the birches', at: 1690, clear: [open(-1, 10, 20)], build: (k) => herd(k, { kind: 'deer', count: 4, x: -13, fawns: 2 }) },
  { name: 'Geese going south', at: 1820, clear: [[-10, 30, -14, 14]], build: (k) => geese(k, { count: 9, height: 13 }) },
  { name: 'Birch picnic', at: 1960, clear: [open(1, 10, 23)], build: (k) => camp(k, { x: 14, tents: [hue.ochre], people: 2 }) },
  { name: 'Old mill in the hollow', at: 2080, clear: [open(-1, 10, 24, 30)], build: (k) => mill(k, k.ground(0, -17)) },
  {
    name: 'Scarlet sail in the sound', at: 2190, clear: [open(1, 24, 80, 30)],
    build(k) { sail(k, { x: 34, scale: 1.25 }); for (const along of [-14, 3, 18]) skerry(k, along + 20, 52 + along * 0.4, { r: 4.5, pines: 2 }); wake(k, k.afloat(0, 34), 9, 3); },
  },
  { name: 'Causeway, first arches', at: 2320, clear: [[-60, 45, -26, 26]], build: (k) => { causewayTowers(k, -40); viaductSpan(k, -40, 40); skerry(k, -18, -34, { r: 7, pines: 5 }); } },
  {
    name: 'Causeway, the channel', at: 2400, clear: [[-45, 45, -60, 60]],
    build(k) {
      viaductSpan(k, -40, 40);
      sail(k, { x: -30, along: 6, main: hue.gold, jib: hue.scarlet, scale: 1.1 });
      sail(k, { x: 38, along: 14, main: hue.petrol, scale: 1.2 });
      rowBoat(k, k.afloat(-6, 27, 0.3), hue.red);
      gulls(k, k.afloat(10, -26, 0, 15), 6);
    },
  },
  { name: 'Causeway, the far tower', at: 2480, clear: [[-45, 55, -26, 26]], build: (k) => { viaductSpan(k, -40, 40); causewayTowers(k, 40); skerry(k, 0, 36, { r: 8, pines: 3, hut: hue.ochre }); } },
  {
    name: 'Dinghies on the moorings', at: 2620, clear: [open(-1, 14, 45, 30)],
    build(k) { [hue.cream, hue.red, hue.gold].forEach((tint, i) => rowBoat(k, k.afloat((i - 1) * 7, -22 - (i % 2) * 6, 0.4 - i * 0.3), tint)); buoys(k, -36, 4); jetty(k, { along: 8, from: 10, to: 22, side: -1 }); },
  },
  { name: 'Camp by the cove', at: 2760, clear: [open(1, 11, 24, 22)], build: (k) => camp(k, { x: 13.5, people: 4 }) },
  { name: 'Teal camper', at: 2880, clear: [open(-1, 9, 21)], build: (k) => { camper(k, k.ground(0, -15.5, 0.5), { stripe: hue.petrol }); const f = k.ground(-8, -10.5); sitting(k, f, hue.scarlet); flag(k, f, 0.6, 2, { race: true }); } },
  { name: 'Kayaks to borrow', at: 3010, clear: [open(1, 8, 40, 20)], build: (k) => { kayakRack(k, k.ground(0, 13, 0.7)); jetty(k, { along: 9, from: 22, to: 38, side: 1 }); person(k, k.ground(-4, 10.5), 0, 0, { top: hue.gold, cheer: true }); } },
  { name: 'Songs by the fire', at: 3130, clear: [open(-1, 10, 24)], build: (k) => { camp(k, { x: -13.5, tents: [hue.red, hue.red], people: 4 }); const f = k.ground(-1, -11); k.ball(f, -0.45, 1, 0, 0.32, hue.ochre, 0.26, 7, 4); k.beam(f, [-0.45, 1.05, 0.2], [-0.45, 1.35, 1], 0.09, hue.bark); } },
  { name: 'Cairns at the gorge', at: 3240, clear: [open(1, 7, 15)], build: (k) => { cairn(k, k.ground(-4, 11.5)); cairn(k, k.ground(4, 12.5), 0.65); bunting(k, k.ground(-4, 11.5), [0.7, 3, -1.1], [0.7, 2.4, -9], 0.5); } },
  { name: 'Granite needles', at: 3350, clear: [open(-1, 14, 30)], build: (k) => { crags(k, { side: -1, from: -16, to: 18, x: 14, low: 8, high: 20 }); crags(k, { side: 1, from: -14, to: 26, x: 17, low: 8, high: 17 }); } },
  { name: 'First cascade', at: 3420, clear: [open(1, 8, 30, 25)], build: (k) => waterfall(k, { side: 1, width: 6, streaks: 1 }) },
  { name: 'Red heather wall', at: 3465, clear: [open(-1, 14, 26)], build: (k) => { crags(k, { side: -1, from: -20, to: 24, x: 14, low: 7, high: 15 }); crags(k, { side: 1, from: -26, to: 28, x: 18, low: 12, high: 20 }); } },
  { name: 'Veil falls', at: 3510, clear: [open(1, 14, 34, 40)], build: (k) => { waterfall(k, { side: 1, width: 15 }); person(k, k.ground(-14, 8.5), 0, 0, { top: hue.gold }); } },
  { name: 'High footbridge', at: 3545, clear: [[-6, 6, -28, 28]], build: (k) => { hangingBridge(k, 0); crags(k, { side: 1, from: 6, to: 40, x: 16, low: 9, high: 18 }); crags(k, { side: -1, from: -20, to: 40, x: 15, low: 8, high: 16 }); } },
  { name: 'Goats on the ledges', at: 3670, clear: [open(-1, 9, 26)], build: (k) => herd(k, { kind: 'goat', count: 4, x: -12.5 }) },
  { name: 'Dragon spring', at: 3780, clear: [open(1, 5, 18)], build: (k) => { spring(k, k.ground(0, 12.5, 0.4)); person(k, k.ground(-5, 10.5), 0, 0, { top: hue.scarlet }); } },
  { name: 'Mill village', at: 3890, clear: [open(-1, 22, 30, 25)], build: (k) => { mill(k, k.ground(0, -18)); houseRow(k, { count: 2, x: -17, first: 1, step: 34 }); fence(k, { from: -26, to: 26, x: -10.5, picket: true }); } },
  { name: 'Maypole green', at: 4010, clear: [open(1, 16, 28, 20)], build: (k) => { maypole(k, k.ground(-7, 13.5)); houseRow(k, { count: 2, x: 20, first: 1, along: 8 }); fans(k, { count: 4, side: 1, along: -10, x: 9.5 }); } },
  { name: 'Sheep pasture', at: 4075, clear: [open(-1, 16, 30)], build: (k) => { sheep(k, 0, -12, 11); fence(k, { from: -18, to: 18, x: -9.4, tint: '#8b5a3c' }); } },
  { name: 'First race camper', at: 4130, clear: [open(-1, 10, 21)], build: (k) => { camper(k, k.ground(0, -15.5, 0.4), { stripe: hue.scarlet }); fans(k, { count: 6, side: -1, along: -6 }); } },
  { name: 'Bicycle workshop', at: 4250, clear: [open(1, 14, 28, 20)], build: (k) => { houseRow(k, { count: 2, x: 17, first: 2 }); hangingBicycle(k, -12, 13.5, 3); fans(k, { count: 4, side: 1, along: -20 }); bales(k, 4, -16, 5); } },
  {
    name: 'Climb gate', at: 4380, clear: [[-35, 12, -14, 14]],
    build(k) {
      raceGate(k, { label: 'Climb', tint: hue.petrol, post: hue.petrol });
      fans(k, { count: 7, side: -1, along: -11 });
      fans(k, { count: 7, side: 1, along: -9 });
      balloon(k, { x: 66, up: 26, along: 60, scale: 0.8, a: hue.petrol });
    },
  },
];
