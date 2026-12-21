import type { Kit } from './kit';
import type { Sight } from './land';
import { person } from './props';
import { beast, gallop, gulls, hare, herd, heron, skein, swans, takeoff } from './riverside-animals';
import { barge, cruise, hull, moored, paddleSteamer, race, sailboat, skiff, trawler } from './riverside-boats';
import { barn, chapel, chateau, clock, glasshouse, grandstand, marketHall, platform, tent, townHouse, waterMill, wheel, windmill } from './riverside-buildings';
import { allotments, barrels, cart, ladder, orchard, scarecrow, sunflowers, tractor, trailer, tubs, vines, wall } from './riverside-farm';
import { bike, crowd, fence, flag, jumpers, line, link, loop, overhead, parasol, plant, shift, stalls, stripes, TEAM, TINT, travel } from './riverside-parts';
import { airship, balloon, balloonSeller, bandstand, biplane, carousel, coaster, coveredBridge, ferrisWheel, horsePaddock, kite, parachutes, swingRide } from './riverside-wonders';

const RAINBOW = [TINT.red, TINT.milk, TINT.brass];
/** Marker balls in a row on the water. */
function buoys(k: Kit, from: number, to: number, x: number, tint: string) {
  for (let d = from; d <= to; d += 6) { const f = k.afloat(d, x); k.ball(f, 0, 0.3, 0, 0.6, tint, 0.6, 8, 5); k.pillar(f, 0, 0.7, 0, 0.07, 1.4, TINT.milk, 0.05, 5); k.poly(f, TINT.red, [[0, 2.1, 0], [0.8, 1.8, 0.1], [0, 1.5, 0]]); }
}
function reeds(k: Kit, along: number, x: number, count: number, spread = 16) {
  for (let i = 0; i < count; i++) {
    const f = k.ground(along + (k.random() - 0.5) * spread * 2, x + Math.sign(x) * k.random() * spread * 0.5);
    if (f.base.y < k.afloat(0, x).base.y - 1.2) continue;
    for (let n = 0; n < 5; n++) {
      const h = 1 + k.random() * 1.6, a = n * 1.3, lean = 0.3 + k.random() * 0.4;
      k.face(n % 2 ? '#6a9c4a' : '#87b25a', 1, f(Math.cos(a) * 0.12, -0.3, Math.sin(a) * 0.12), f(Math.cos(a) * 0.12 + 0.16, -0.3, Math.sin(a) * 0.12), f(Math.cos(a) * lean, h, Math.sin(a) * lean));
      if (n < 2) k.pillar(f, Math.cos(a) * 0.2, h * 0.7, Math.sin(a) * 0.2, 0.09, 0.45, '#6b4128', 0.09, 5);
    }
  }
}
function canoe(k: Parameters<typeof hull>[0], f: Parameters<typeof hull>[1], tint: string) {
  hull(k, f, 4.6, 1, 0.42, tint, TINT.wood);
  for (const z of [-0.7, 0.9]) person(k, shift(f, 0, -0.35, z), 0, 0, { top: TINT.brass, scale: 0.85 });
  k.beam(f, [-1.1, 0.3, -0.8], [0.7, 1.5, -0.5], 0.07, TINT.wood);
}

/** From the vineyards through the fen, the fair and the sunflowers to the regatta and home. */
export const secondHalf: Sight[] = [
  { name: 'Vine terraces', at: 4400, clear: [[-38, 38, -42, -8.5]], build(k) { vines(k, -37, 37, -1); wall(k, -36, 36, -9.2, 0.6); person(k, k.ground(-3, -8.2), 0, 0, { top: TINT.lilac, hair: TINT.straw }); tubs(k, 2, -8, 2); } },
  {
    name: 'Wine press', at: 4500, clear: [[-9, 14, 9, 25]],
    build(k) {
      const f = k.ground(0, 17);
      k.pillar(f, 0, -0.5, 0, 2.1, 2.7, TINT.plank, 2.3, 12);
      for (const y of [0.2, 1, 1.8]) k.pillar(f, 0, y, 0, 2.2 + y * 0.05, 0.18, TINT.dark, 2.22 + y * 0.05, 12, false);
      k.pillar(f, 0, 2, 0, 0.14, 2.4, TINT.brass, 0.14, 6); k.beam(f, [-1.7, 3.6, 0], [1.7, 3.6, 0], 0.18, TINT.wood);
      for (const u of [-3, 3]) for (const v of [-3, 3]) k.beam(f, [u, -1, v], [u, 4.6, v], 0.3, TINT.wood);
      k.roof(f, 0, 4.6, 0, 7, 2.2, 7, TINT.brick, undefined, 'z');
      barrels(k, 9, 15); tubs(k, -6, 10.5, 3);
    },
  },
  { name: 'Chateau', at: 4640, clear: [[-60, 14, -45, -12]], build(k) { chateau(k, 0, -33); for (let i = 0; i < 6; i++) plant(k, -14 + i * 5, -22 - (i % 2) * 2, 'poplar', 6 + k.random() * 2); balloon(k, 40, -70, 38, [TINT.lilac, TINT.milk], { size: 0.8 }); } },
  { name: 'Horses', at: 4770, clear: [[-19, 19, 5.7, 7]], build(k) { horsePaddock(k, 0, 13); fence(k, -18, 18); gallop(k, -40, 60, 10, (s, o) => beast(s, o, 1.7, { body: '#7a4630', legs: TINT.milk }, { mane: '#2b1f1d', neck: 0.45 }), 28); } },
  { name: 'Grape harvest', at: 4880, clear: [[-38, 38, -44, -8.5]], build(k) { vines(k, -37, 37, -1, 11.5, 44); tubs(k, -8, -9, 6); for (const d of [-3, 6]) person(k, k.ground(d, -8), 0, 0, { top: d < 0 ? TINT.blue : TINT.red, hair: TINT.straw, cheer: d < 0 }); balloon(k, -20, 60, 34, [TINT.red, TINT.brass], { size: 0.8 }); } },
  { name: 'Chapel', at: 5015, clear: [[-12, 14, 9, 28]], build(k) { chapel(k, 0, 20); gulls(k, -4, 18, 20, 7, 6, '#f3ead8'); } },
  { name: "Cooper's yard", at: 5120, clear: [[-12, 14, -26, -9]], build(k) { townHouse(k, k.ground(-4, -20), TINT.plank, { h: 3.2, roof: TINT.brick, shutters: TINT.milk }); barrels(k, 5, -13); person(k, k.ground(2, -10), 0, 0, { top: TINT.red }); const f = k.ground(9, -12); for (const z of [0, 1.2, 2.2]) wheel(k, f, 0, 0.8, z, 0.9, TINT.wood, TINT.brass, 0.2); } },
  { name: 'Hilltop mills', at: 5180, clear: [[-60, 60, 85, 130]], build(k) { for (const [d, x] of [[-36, 100], [4, 108], [44, 98]]) windmill(k, d, x, { size: 1, wall: d ? TINT.milk : '#f2b98b', shutters: d ? TINT.blue : TINT.red, speed: 0.36 }); } },
  { name: 'Water mill', at: 5280, clear: [[-30, 14, 9, 30]], build: (k) => waterMill(k, 0, 19) },
  {
    name: "Keeper's cottage", at: 5410, clear: [[-9, 12, -26, -8]],
    build(k) { townHouse(k, k.ground(0, -18), '#5fa3c4', { h: 3.2, shutters: TINT.milk }); flag(k, k.ground(7, -11), 0, 0, 0, 6, TINT.red, 1.6); stripes(k, { from: -9, to: 9, side: -1, near: 9.5, far: 13, width: 1.8, tints: [TINT.pink, TINT.milk] }); person(k, k.ground(4, -9), 0, 0, { top: TINT.brass, cheer: true }); },
  },
  {
    name: 'Lock', at: 5520, clear: [[-22, 22, 14, 46]],
    build(k) {
      for (const x of [22, 42]) for (let d = -18; d < 18; d += 3) { const [a, b] = [k.afloat(d, x).base, k.afloat(d + 3, x).base]; link(k, a.clone().setY(a.y + 0.2), b.clone().setY(b.y + 0.2), 3, d % 2 ? TINT.stone : '#cbbb9d'); link(k, a.clone().setY(a.y + 1.9), b.clone().setY(b.y + 1.9), 0.5, TINT.milk); }
      for (const d of [-15, 15]) { const f = k.afloat(d, 32); for (const u of [-1, 1]) { k.beam(f, [u * 9.3, 0.8, 0], [0, 0.8, -1.8], 2.4, TINT.wood); k.beam(f, [u * 12, 2.4, 0.6], [0, 2.4, -1.8], 0.5, TINT.milk); } }
      moored(k, 0, 32, (s, o) => barge(s, o, TINT.red)); crowd(k, -3, 7, 5, 0.6);
    },
  },
  { name: 'Anglers', at: 5630, clear: [[-10, 10, -18, -8]], build(k) { travel(k, line(-40, 50, 5, (d) => k.ground(d, -10).base), (s, o) => { for (let i = 0; i < 3; i++) { const g = shift(o, (i % 2) * 0.8, 0, i * 1.6, Math.PI / 2); person(s, g, 0, 0, { top: TEAM[i], scale: 0.95 }); s.beam(g, [0, 1.1, 0.3], [-1.2, 3.2, 0.3], 0.05, TINT.red); } }, (seconds) => loop(seconds, 60, 0.4), (object, seconds) => { object.position.y += Math.abs(Math.sin(seconds * 4)) * 0.06; }); bike(k, k.ground(3, -8.4), TINT.brass); } },
  { name: 'Lateen sail', at: 5740, build(k) { cruise(k, -70, 80, 30, (s, o) => sailboat(s, shift(o, 0, 0, 0, 0, 1.4), TINT.brass, TINT.red), 50, 0.4); gulls(k, 0, 26, 5, 6); } },
  { name: 'Herons', at: 5870, clear: [[-14, 14, 8, 22]], build(k) { for (const [d, x] of [[-4, 9.6], [1, 11.5], [6, 10]]) heron(k, k.ground(d, x, d), 1.15); reeds(k, 0, 11, 40); } },
  {
    name: "Birder's hide", at: 5950, clear: [[-9, 9, -23, -9]],
    build(k) {
      const f = k.ground(0, -16);
      for (const u of [-2.2, 2.2]) for (const v of [-2.2, 2.2]) k.beam(f, [u, -2, v], [u, 6.2, v], 0.34, TINT.wood);
      k.box(f, 0, 3, 0, 5.4, 0.3, 5.4, TINT.plank); k.box(f, 0, 3.3, 0, 5, 1.1, 5, TINT.plank); k.box(f, 0.6, 3.3, 0, 3.6, 2.8, 4.6, TINT.wood); k.box(f, 0, 5.4, 0, 5, 0.8, 5, TINT.plank);
      k.roof(f, 0, 6.2, 0, 6, 1.8, 6, '#3f6d4b', TINT.plank, 'z'); ladder(k, f, -3.4, 0, 3.2); person(k, shift(f, -1.8, 3.3, 0.8), 0, 0, { top: TINT.leaf });
      herd(k, 16, -14, 3, 10);
    },
  },
  { name: 'Swan family', at: 6060, build(k) { swans(k, 34, 4, 0.4); swans(k, 26, 2, 0.6); reeds(k, 0, 12, 34); for (let i = 0; i < 16; i++) { const f = k.afloat(-20 + i * 2.6, 29 + (i % 3) * 3); k.pillar(f, 0, 0.02, 0, 0.8, 0.05, '#6aa84f', 0.8, 7); if (i % 2) k.ball(f, 0, 0.3, 0, 0.3, TINT.pink, 0.3, 6, 3); } } },
  { name: 'Egrets take off', at: 6190, clear: [[-14, 14, -20, -8]], build: (k) => takeoff(k, 0, -13, 7, 3, '#ffffff', '#f4efe2', 0.35) },
  { name: 'Canoes', at: 6300, build(k) { cruise(k, -40, 60, 32, (s, o) => { canoe(s, o, TINT.red); canoe(s, shift(o, 2.4, 0, 5), TINT.blue); }, 36, 0.4); reeds(k, 0, 12, 24); takeoff(k, 20, 16, 6, 3.2, '#f58fa8', '#e2506f', 0.7, 60); } },
  { name: 'Fair stalls', at: 6440, clear: [[-14, 18, -20, -7]], build(k) { stalls(k, -10, -12.5, 5, [TINT.pink, TINT.brass, TINT.sky]); crowd(k, -8, -8.6, 9, 0.5); for (const d of [-12, 0, 12]) flag(k, k.ground(d, -10), 0, 0, 0, 6.5, d ? TINT.blue : TINT.red, 1.8); overhead(k, 16); overhead(k, 2); } },
  { name: 'Big top', at: 6550, clear: [[-18, 18, 7, 38]], build(k) { tent(k, 0, 25, 11); tent(k, 18, 21, 5, TINT.blue); crowd(k, -6, 9, 8, 0.6, 2); overhead(k, 0); } },
  { name: 'Coaster', at: 6610, clear: [[-34, 34, -44, -11]], build(k) { coaster(k, 0, -28); crowd(k, -5, -8, 6, 0.8); } },
  { name: 'Ferris wheel', at: 6700, clear: [[-30, 20, -50, -9]], build(k) { ferrisWheel(k, 0, -31); stalls(k, 14, -12, 2); crowd(k, -6, -8, 8, 0.6); } },
  { name: 'Carousel', at: 6790, clear: [[-14, 16, 7, 32]], build(k) { carousel(k, 0, 20); crowd(k, -6, 9, 7, 0.4); overhead(k, 14, [TINT.lilac, TINT.brass, TINT.milk]); } },
  { name: 'Swing ride', at: 6860, clear: [[-12, 12, -34, -9]], build(k) { swingRide(k, 0, -23); tent(k, 18, -24, 5, TINT.lilac); } },
  { name: 'Balloon seller', at: 6930, clear: [[-6, 6, 7, 14]], build(k) { balloonSeller(k, 0, 9.5); jumpers(k, 2.5, 8, 3); tent(k, -4, 24, 6.5, TINT.brass); } },
  { name: 'Bandstand', at: 7010, clear: [[-9, 14, 7, 24]], build(k) { bandstand(k, 0, 17); crowd(k, 7, 9, 8, 0.7, 2); } },
  { name: 'Lemonade', at: 7120, clear: [[-12, 16, -20, -7]], build(k) { stalls(k, -8, -12, 4, [TINT.brass, TINT.lime, TINT.milk]); crowd(k, -6, -8, 7, 0.4); fence(k, -12, 14, -6.2); overhead(k, 8); overhead(k, -8, [TINT.lime, TINT.milk, TINT.brass]); } },
  { name: 'Sunflowers', at: 7260, clear: [[-37, 37, -44, -7]], build(k) { sunflowers(k, -36, 36, -1); scarecrow(k, shift(k.ground(-4, -13), 0, 0, 0, 0, 1.4)); } },
  { name: 'Red sail', at: 7350, build(k) { cruise(k, -80, 80, 36, (s, o) => sailboat(s, shift(o, 0, 0, 0, 0, 1.6), TINT.red), 55, 0.4); buoys(k, -6, 6, 26, TINT.blue); } },
  { name: 'Balloon launch', at: 7460, clear: [[-14, 14, -36, -8]], build(k) { balloon(k, 0, -24, 26, RAINBOW, { launch: true, size: 1.05 }); crowd(k, -5, -9, 7, 0.9); balloon(k, 70, 48, 32, [TINT.blue, TINT.sky, TINT.milk], { bands: true }); balloon(k, 110, -60, 44, [TINT.lilac, TINT.pink, TINT.milk]); } },
  {
    name: 'Picnic', at: 7560, clear: [[-9, 9, -20, -7]],
    build(k) {
      const f = k.ground(0, -10.5);
      for (let i = 0; i < 24; i++) k.box(f, -1.5 + (i % 4), 0.05, -2 + Math.floor(i / 4) * 0.8, 1, 0.04, 0.8, (i + Math.floor(i / 4)) % 2 ? TINT.milk : TINT.red);
      for (const d of [-4, 5]) parasol(k, k.ground(d, -12), TINT.blue); crowd(k, -2, -9, 4, 0.6); kite(k, 7, -11, 13, [TINT.brass, TINT.orange]);
      balloon(k, 60, -40, 24, [TINT.orange, TINT.brass, TINT.red]); balloon(k, 95, 70, 46, [TINT.leaf, TINT.lime, TINT.milk], { bands: true });
    },
  },
  { name: 'River balloons', at: 7640, build(k) { balloon(k, 0, 38, 22, [TINT.blue, TINT.milk]); balloon(k, 30, 66, 36, [TINT.red, TINT.orange, TINT.brass], { size: 0.8, bands: true }); stripes(k, { from: -30, to: 30, side: -1, tints: [TINT.pink, TINT.milk, TINT.lilac], near: 11, far: 34 }); } },
  { name: 'Kites', at: 7720, clear: [[-14, 20, -22, -7]], build(k) { kite(k, -8, -11, 12, [TINT.red, TINT.brass]); kite(k, 2, -13, 18, [TINT.blue, TINT.milk]); kite(k, 12, -11, 23, [TINT.lilac, TINT.lime]); crowd(k, -4, -8.4, 5, 0.6); } },
  { name: 'Biplane', at: 7800, build(k) { biplane(k, 22, 20); cruise(k, -60, 80, 30, (s, o) => sailboat(s, o, TINT.brass, TINT.blue), 45, 0.3); buoys(k, -10, 10, 24, TINT.orange); } },
  { name: 'Parachutes', at: 7870, build(k) { parachutes(k, 10, -26, 3); gallop(k, -50, 50, -9, (s, o) => hare(s, o, 1.3), 34, 0.7, 7); } },
  { name: 'Last sunflowers', at: 7950, clear: [[-30, 30, -44, -7]], build(k) { sunflowers(k, -28, 28, -1, 12, 28, 130); tractor(k, k.ground(-2, -9.4)); trailer(k, k.ground(-7.6, -9.4), 'flowers'); for (const d of [2, 3.4, 5]) person(k, k.ground(d, -8), 0, 0, { top: TINT.red, cheer: true }); } },
  { name: 'Covered bridge', at: 8060, clear: [[-42, 42, -17, 17]], build: coveredBridge },
  { name: 'Cider stalls', at: 8150, clear: [[-10, 16, 8, 22]], build(k) { stalls(k, -6, 13, 4, [TINT.red, TINT.lime, TINT.orange]); wheel(k, k.ground(10, 13), 0, 1.4, 0, 1.6, TINT.stone, TINT.wood, 0.7); crowd(k, -4, 9, 5, 0.3); } },
  { name: 'Red barge', at: 8240, build(k) { cruise(k, -70, 80, -30, (s, o) => barge(s, o, TINT.red), 55, 0.5); gulls(k, 0, -28, 8, 7); } },
  { name: 'Orchard', at: 8350, clear: [[-32, 32, 7.5, 36]], build(k) { orchard(k, -30, 30, 1); ladder(k, k.ground(-3, 11.4), 0, 0); person(k, k.ground(1, 10), 0, 0, { top: TINT.blue, cheer: true }); tubs(k, 4, 9, 4, TINT.red); } },
  { name: 'Orchard wagon', at: 8420, clear: [[-32, 32, 7.5, 36]], build(k) { orchard(k, -30, 30, 1); travel(k, line(-30, 36, 4, (d) => k.ground(d, 8.6).base), (s, o) => { beast(s, o, 1.6, { body: '#9a5a35', legs: TINT.milk }, { mane: '#3b2a26', neck: 0.42 }); trailer(s, shift(o, 0, 0, 4.8), 'fruit'); }, (seconds) => loop(seconds, 40, 0.4), (object, seconds) => { object.position.y += Math.abs(Math.sin(seconds * 3)) * 0.05; }); } },
  { name: 'White sails', at: 8490, build(k) { cruise(k, -60, 80, -28, (s, o) => sailboat(s, o, TINT.blue), 48, 0.3); cruise(k, -60, 80, -44, (s, o) => sailboat(s, o, TINT.sky), 56, 0.6); buoys(k, -12, 12, -24, TINT.brass); } },
  { name: 'Cider barn', at: 8600, clear: [[-12, 14, 8, 28]], build(k) { barn(k, k.ground(0, 20), '#93b08a', TINT.brick); cart(k, k.ground(9, 11.5), TINT.red, [TINT.red, TINT.lime]); for (let i = 0; i < 3; i++) { const f = k.ground(-6 + i * 2.4, 11); k.box(f, 0, 0, 0, 1.7, 0.8, 1.7, TINT.plank); for (let n = 0; n < 12; n++) k.ball(f, -0.55 + (n % 4) * 0.36, 0.85, -0.5 + Math.floor(n / 4) * 0.5, 0.24, i % 2 ? TINT.lime : TINT.red, 0.24, 5, 3); } } },
  {
    name: 'Start pontoon', at: 8740,
    build(k) {
      const f = k.afloat(0, -22);
      platform(k, f, 3.4, 18, 0.9); for (let i = 0; i < 5; i++) k.box(f, 0, 0, -7 + i * 3.5, 3.6, 0.5, 1, TINT.blue);
      for (let i = 0; i < 5; i++) person(k, shift(f, 0, 0.9, -6 + i * 3), 0, 0, { top: i % 2 ? TINT.red : TINT.blue, cheer: true });
      for (const v of [-8, 8]) flag(k, f, 0, 0.9, v, 6, v < 0 ? TINT.red : TINT.blue, 2);
      for (const x of [-26, -30]) moored(k, 0, x, (s, o) => skiff(s, o, x < -27 ? TINT.red : TINT.blue));
    },
  },
  { name: 'Grandstand', at: 8850, clear: [[-14, 14, 8, 24]], build(k) { grandstand(k, 0, 13, 15); jumpers(k, 10, 8.6, 4); } },
  { name: 'Airship', at: 8930, build: (k) => airship(k, -45, 34) },
  { name: 'Regatta', at: 9000, build(k) { race(k, -190, 240, [-22, -29, -36], [TINT.red, TINT.blue, TINT.brass]); buoys(k, -48, 48, -18.5, TINT.orange); crowd(k, -14, 7.5, 12, 0.8, 2); fence(k, -18, 18, 6.2, TINT.blue); } },
  { name: 'Regatta crowd', at: 9080, clear: [[-14, 14, -10, -6]], build(k) { crowd(k, -10, -7.6, 9, 0.9); fence(k, -14, 12, -6.2, TINT.red); overhead(k, 10); tent(k, 0, 24, 6, TINT.blue); tent(k, -13, 22, 5, TINT.red); } },
  {
    name: 'Timekeepers', at: 9150, clear: [[-9, 12, 8, 22]],
    build(k) {
      const f = k.ground(0, 15);
      for (const u of [-1.8, 1.8]) for (const v of [-1.8, 1.8]) k.beam(f, [u, -2, v], [u, 6, v], 0.36, TINT.blue);
      k.box(f, 0, 6, 0, 4.4, 3.6, 4.4, TINT.milk); k.box(f, -2.23, 7.2, 0, 0.1, 1.5, 3.6, TINT.glass); k.box(f, 0, 9.6, 0, 5, 0.3, 5, TINT.red); clock(k, f, 0, 7.8, 2.22, 1.5);
      for (const v of [-2, 2]) flag(k, f, 0, 9.8, v, 3, TINT.red, 1.4); crowd(k, 4, 9, 7, 0.6);
      for (const x of [-17, -39]) flag(k, k.afloat(20, x), 0, -1, 0, 8, x < -20 ? TINT.blue : TINT.red, 2.4);
    },
  },
  {
    name: 'Fire boat', at: 9250,
    build(k) {
      moored(k, 0, -28, (s, o) => trawler(s, o, TINT.red));
      k.moving(k.afloat(0, -28), (s, o) => { for (const u of [-1, 0, 1]) for (let i = 0; i < 12; i++) { const p = (n: number): [number, number, number] => [u * n * 0.75, 3 + n * 2.3 - n * n * 0.17, -3 - n * 0.7 * (u ? 1 : 1.5)]; s.beam(o, p(i), p(i + 1), 0.22 + i * 0.06, i % 2 ? '#e8f8fb' : '#c4e8f0', 0.28 + i * 0.06); } }, (object, seconds) => { object.scale.y = 1 + Math.sin(seconds * 2.2) * 0.12; object.rotation.y = Math.sin(seconds * 0.5) * 0.3; });
      crowd(k, -6, 7, 6, 0.6);
    },
  },
  { name: 'Allotments', at: 9370, clear: [[-18, 18, 8, 34]], build(k) { allotments(k, 0, 12); townHouse(k, k.ground(-14, 31), TINT.leaf, { h: 3, w: 4 }); scarecrow(k, k.ground(-8, 9.4)); person(k, k.ground(5, 9.6), 0, 0, { top: TINT.lilac, hair: TINT.straw }); } },
  { name: 'Club dock', at: 9490, clear: [[-14, 14, -17, -9]], build(k) { platform(k, k.afloat(0, -18), 4, 20, 1.2); [TINT.red, TINT.brass, TINT.blue, TINT.lilac].forEach((tint, i) => moored(k, -9 + i * 6, -22.5, (s, o) => skiff(s, o, tint), 0.9)); for (const d of [-9, 9]) flag(k, k.afloat(d, -18), 0, 1.2, 0, 7, d < 0 ? TINT.red : TINT.brass, 1.8); } },
  { name: 'Glasshouse', at: 9620, clear: [[-10, 12, 7, 24]], build(k) { glasshouse(k, 0, 16); tubs(k, 9, 9, 3, TINT.red); } },
  { name: 'Passenger launch', at: 9740, build(k) { cruise(k, -100, 120, -34, (s, o) => paddleSteamer(s, shift(o, 0, 0, 0, 0, 0.8)), 75, 0.45, 0.01); skein(k, -26, 22); overhead(k, 0, [TINT.brass, TINT.milk]); } },
  { name: 'Rose houses', at: 9800, clear: [[-16, 16, 9, 30]], build(k) { marketHall(k, 0, 18); crowd(k, -4, 7.4, 7, 0.5); } },
  { name: 'Homecoming', at: 9880, clear: [[-14, 14, 9, 30]], build(k) { townHouse(k, k.ground(-7, 17), '#f4b8a8'); townHouse(k, k.ground(5, 18), TINT.milk, { ridge: 'x', shutters: TINT.red }); stalls(k, 11, 11.5, 2); overhead(k, 0); balloon(k, 30, -55, 30, RAINBOW, { size: 0.9 }); moored(k, 0, -24, (s, o) => trawler(s, o, TINT.brass), 0.3); } },
  { name: 'Finish crowd', at: 9950, clear: [[-20, 20, -10, 10]], build(k) { for (const side of [-1, 1]) { crowd(k, -14, side * 7, 14, 0.8, 2); fence(k, -18, 18, side * 6, side < 0 ? TINT.blue : TINT.red); for (const d of [-12, 0, 12]) flag(k, k.ground(d, side * 9.4), 0, 0, 0, 6, d ? TINT.red : TINT.blue, 1.6); } overhead(k, -14); overhead(k, 4); } },
];
