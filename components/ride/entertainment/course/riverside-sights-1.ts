import type { Sight } from './land';
import { bunting, person } from './props';
import { beast, COW, dog, gallop, gulls, hare, herd, HORSE, sheep, skein, swans } from './riverside-animals';
import { barge, cruise, moored, paddleSteamer, sailboat, skiff, trawler } from './riverside-boats';
import { barn, marketHall, platform, spire, townHouse, wheel, windmill } from './riverside-buildings';
import { avenue, cart, combine, hayStack, scarecrow, silo, tractor, trailer, tubs } from './riverside-farm';
import { awning, bike, crowd, fence, flag, jumpers, line, link, loop, overhead, parasol, plant, shift, stalls, stripes, TEAM, TINT, travel } from './riverside-parts';
import { express, gallery, rails, semaphore, steelBridge } from './riverside-wonders';

/** From the lap gate through the flower fields, the steel bridge and the railway. */
export const firstHalf: Sight[] = [
  {
    name: 'Lap gate', at: 0, clear: [[-30, 30, -12, 12]],
    build(k) {
      const f = k.road(0);
      for (const x of [-5.8, 5.8]) {
        k.box(f, x, -1.5, 0, 0.7, 11.2, 0.7, TINT.milk);
        for (const y of [0.2, 1.8, 3.4, 5, 6.6]) k.box(f, x, y, 0, 0.74, 0.8, 0.74, TINT.red);
        k.ball(f, x, 10.2, 0, 0.55, TINT.brass, 0.6, 8, 5);
        flag(k, f, x, 10.5, 0, 2.6, x < 0 ? TINT.blue : TINT.red, 1.3);
      }
      k.box(f, 0, 7.9, 0, 11.6, 1.65, 0.7, TINT.blue);
      for (const y of [7.75, 9.5]) k.box(f, 0, y, 0, 12, 0.18, 0.85, TINT.milk);
      for (const x of [-4.6, 4.6]) for (let i = 0; i < 12; i++) k.box(f, x - 0.75 + (i % 4) * 0.5, 7.98 + Math.floor(i / 4) * 0.5, 0.36, 0.5, 0.5, 0.05, (i + Math.floor(i / 4)) % 2 ? TINT.milk : TINT.dark);
      k.sign(f, 0, 8.72, 0.42, 6, 1.5, 'Lap');
      for (const side of [-1, 1]) { crowd(k, -20, side * 6.9, 9, 0.7); crowd(k, 5, side * 6.9, 9, 0.6); fence(k, -24, 18, side * 5.9, side < 0 ? TINT.blue : TINT.red); }
      overhead(k, 18);
      overhead(k, -16);
    },
  },
  { name: 'Lap cheer', at: 20, build(k) { jumpers(k, 8, 8.4, 6); jumpers(k, 2, -8.4, 6); } },
  {
    name: 'Quay', at: 62, clear: [[-20, 20, -17, -8]],
    build(k) {
      for (let d = -14; d < 14; d += 3) {
        const p = (along: number, x: number) => k.ground(along, x, 0, -k.rise(along, x) + 0.12)(0, 0, 0);
        k.quad(TINT.plank, p(d, -9), p(d, -16), p(d + 2.85, -16), p(d + 2.85, -9));
        link(k, p(d, -15.8).setY(p(d, -9).y - 5), p(d, -15.8).setY(p(d, -9).y + 0.7), 0.4, TINT.wood);
      }
      for (const [d, x, tint] of [[-9, -19, TINT.blue], [3, -21, TINT.red]] as const) moored(k, d, x, (s, o) => skiff(s, o, tint), 0.2);
      stalls(k, -4, -11.5, 2, ['#9fb8c4', '#c9d9df', TINT.pink]);
      for (let i = 0; i < 5; i++) k.box(k.ground(-12 + i * 1.6, -11), 0, 0, 0, 1.1, 0.7 + (i % 2) * 0.6, 1.1, i % 2 ? TINT.blue : TINT.orange);
    },
  },
  { name: 'Paddle steamer', at: 110, build: (k) => cruise(k, -90, 220, -38, paddleSteamer, 70, 0.35, 0.012) },
  { name: 'Fruit market', at: 145, clear: [[-14, 24, 9, 22]], build(k) { stalls(k, -8, 12.5, 5); crowd(k, -6, 9.4, 7, 0.1); overhead(k, 20, [TINT.brass, TINT.milk, TINT.lilac]); } },
  {
    name: 'River cafe', at: 200, clear: [[-14, 14, -17, -7]],
    build(k) { [TINT.red, TINT.blue, TINT.brass, TINT.lilac].forEach((tint, i) => parasol(k, k.ground(-10 + i * 5.5, i % 2 ? -12.5 : -10), tint)); moored(k, 4, -24, (s, o) => trawler(s, o, TINT.blue), 0.3); gulls(k, 4, -25, 12, 7); },
  },
  {
    name: 'Red sail', at: 265, clear: [[-16, 20, 11, 34]],
    build(k) {
      cruise(k, -70, 90, -27, (s, o) => sailboat(s, o, TINT.red), 45, 0.2);
      (['#ffe3a0', '#a9d6cf', '#ef9779'] as const).forEach((wall, i) => townHouse(k, k.ground(-9 + i * 10, 17 + (i % 2) * 2), wall, { ridge: i % 2 ? 'x' : 'z', shutters: [TINT.blue, TINT.red, TINT.leaf][i], h: i === 1 ? 7 : 5.6 }));
      crowd(k, -4, 7.5, 5, 0.6);
    },
  },
  {
    name: 'Lighthouse', at: 330, clear: [[-10, 10, -90, -70]],
    build(k) {
      const f = k.ground(0, -80);
      k.pillar(f, 0, -3, 0, 5, 4, TINT.stone, 4.6, 10);
      for (let i = 0; i < 6; i++) k.pillar(f, 0, 1 + i * 3, 0, 3.2 - i * 0.24, 3, i % 2 ? TINT.milk : TINT.red, 2.96 - i * 0.24, 10);
      k.pillar(f, 0, 19, 0, 2.6, 0.5, TINT.dark, 2.6, 10);
      k.glow(() => k.pillar(f, 0, 19.5, 0, 1.3, 2, '#ffe9a0', 1.3, 8));
      k.pillar(f, 0, 21.5, 0, 1.8, 1.7, TINT.red, 0.1, 10);
      cruise(k, -60, 90, -48, (s, o) => sailboat(s, o, TINT.brass, TINT.blue), 60, 0.6);
    },
  },
  { name: 'Market hall', at: 395, clear: [[-20, 20, 10, 30]], build(k) { marketHall(k, 0, 18); crowd(k, -8, 9, 6, 0.4); overhead(k, -14, [TINT.red, TINT.milk]); } },
  {
    name: 'Fishing fleet', at: 455, clear: [[-10, 10, -17, -7]],
    build(k) { moored(k, -8, -21, (s, o) => trawler(s, o, TINT.red), 0.15); moored(k, 10, -28, (s, o) => trawler(s, o, TINT.leaf), -0.2); gulls(k, 0, -24, 11, 8); for (const d of [-4, 2]) person(k, k.ground(d, -12, 3), 0, 0, { top: TINT.brass }); },
  },
  {
    name: 'Flower kiosk', at: 515, clear: [[-9, 12, 8, 20]],
    build(k) {
      const f = k.ground(0, 14);
      awning(k, f, 4, 4.5, 2.7, TINT.lilac);
      k.box(f, 0.4, -0.2, 0, 2, 1.1, 3.8, TINT.leaf);
      for (let i = 0; i < 14; i++) { const [x, z] = [-1.4 - (i % 2) * 0.8, -4 + i * 0.6]; k.pillar(f, x, -0.1, z, 0.22, 0.6, TINT.plank, 0.32, 7); for (let n = 0; n < 4; n++) k.ball(f, x + (n % 2) * 0.24 - 0.12, 0.7 + n * 0.08, z + (n > 1 ? 0.16 : -0.1), 0.24, [TINT.pink, TINT.brass, TINT.red, TINT.lilac][(i + (n >> 1)) % 4], 0.24, 5, 3); }
      jumpers(k, 6, 9.5, 3);
    },
  },
  { name: 'Poplar walk', at: 630, clear: [[-60, 60, -13, -7.5], [-60, 60, 7.5, 13]], build: (k) => avenue(k, -54, 54) },
  {
    name: 'Picnic riders', at: 700, clear: [[-8, 8, 7, 18]],
    build(k) { bike(k, k.ground(-3, 9.5), TINT.red); bike(k, k.ground(0, 9.8), TINT.blue); parasol(k, k.ground(3, 12), TINT.brass); crowd(k, -5, 11.5, 4, 0.8); cruise(k, -70, 80, -30, (s, o) => sailboat(s, o, TINT.lilac), 48, 0.5); },
  },
  {
    name: 'Laundry barge', at: 790, build(k) {
      moored(k, 0, -23, (s, o) => { barge(s, o, TINT.blue); for (const z of [-5.5, 5]) s.pillar(o, 0, 1, z, 0.07, 4.2, TINT.wood, 0.06, 5); bunting(s, o, [0, 5, -5.5], [0, 5, 5], 0.4, [TINT.milk, TINT.sky, TINT.pink]); });
      gulls(k, 0, -23, 8, 5, 6);
    },
  },
  { name: 'Swans on the reach', at: 850, build(k) { swans(k, -20, 4); gallop(k, -45, 45, 10, (s, o) => { beast(s, o, 1.6, { ...HORSE, legs: TINT.milk }, { mane: '#3b2a26', neck: 0.45 }); }); } },
  {
    name: 'Milk cottage', at: 910, clear: [[-12, 12, 6, 27]],
    build(k) {
      townHouse(k, k.ground(0, 18), TINT.milk, { h: 3.4, roof: TINT.straw }); fence(k, -9, 9, 9);
      for (let i = 0; i < 26; i++) k.ball(k.ground(-9 + k.random() * 18, 10 + k.random() * 3), 0, 0.35, 0, 0.35, TEAM[i % 8], 0.4, 5, 3);
      k.moving(k.ground(8, 13, 0, 2.2), (s, o) => { for (let i = 0; i < 5; i++) s.poly(o, TEAM[i], [[0, 0, -2.2 + i], [0, 0, -1.4 + i], [0.15, -1.1, -1.4 + i], [0.15, -1.1, -2.2 + i]]); s.beam(o, [0, 0, -2.6], [0, 0, 2.8], 0.04, TINT.dark); }, (object, seconds) => { object.rotation.z = Math.sin(seconds * 1.6) * 0.25; });
    },
  },
  {
    name: 'Village footbridge', at: 980, clear: [[-8, 8, -24, 24]],
    build(k) {
      const f = k.road(0), rise = (x: number) => 8 + 1.8 * (1 - (x / 14) ** 2);
      const shore = k.afloat(0, -23).base.y - f.base.y;
      for (let x = -14; x < 14; x += 2) {
        k.poly(f, TINT.plank, [[x, rise(x), -1.4], [x, rise(x), 1.4], [x + 2, rise(x + 2), 1.4], [x + 2, rise(x + 2), -1.4]]);
        for (const z of [-1.4, 1.4]) { k.beam(f, [x, rise(x) - 0.1, z], [x + 2, rise(x + 2) - 0.1, z], 0.45, TINT.red); k.beam(f, [x, rise(x) + 1.05, z], [x + 2, rise(x + 2) + 1.05, z], 0.15, TINT.milk); k.beam(f, [x, rise(x), z], [x, rise(x) + 1.05, z], 0.12, TINT.milk); }
      }
      for (const side of [-1, 1]) {
        for (const z of [-1.4, 1.4]) { k.beam(f, [side * 14, 8, z], [side * 14, -6, z], 0.5, TINT.red); k.beam(f, [side * 14, 4.5, z], [side * 8, rise(8) - 0.2, z], 0.3, TINT.red); }
        // The far bank is water, so the left ramp comes down on a boardwalk back to the shore.
        const x = side * (side < 0 ? 23 : 25), y = side < 0 ? shore + 0.5 : 0;
        k.beam(f, [side * 14, 8, 0], [x, y, 0], 1.8, TINT.plank);
        for (const z of [-0.85, 0.85]) k.beam(f, [side * 14, 9.95, z], [x, y + 1.9, z], 0.15, TINT.milk);
      }
      k.box(f, -17.5, shore + 0.3, 0, 13, 0.25, 2.2, TINT.plank);
      for (const x of [-23, -17.5]) for (const z of [-0.9, 0.9]) k.box(f, x, shore - 4, z, 0.3, 4.4, 0.3, TINT.wood);
      for (let i = 0; i < 6; i++) person(k, shift(f, -6 + i * 2.4, rise(-6 + i * 2.4), 0.8, Math.PI / 2), 0, 0, { top: TEAM[i], cheer: i % 2 === 0 });
      bunting(k, f, [-13, 8.2, 1.6], [13, 8.2, 1.6], -1.4);
    },
  },
  { name: 'Two sails', at: 1040, build(k) { cruise(k, -80, 60, -26, (s, o) => sailboat(s, o, TINT.red), 50, 0.45); cruise(k, -80, 60, -42, (s, o) => sailboat(s, o, TINT.brass, TINT.red), 62, 0.6); } },
  {
    name: 'Field gate', at: 1120, clear: [[-8, 8, 7, 18]],
    build(k) {
      const f = k.ground(0, 11);
      for (const z of [-4, 0, 4]) k.box(f, 0, -0.4, z, 0.35, 2.3, 0.35, TINT.milk);
      for (const z of [-2, 2]) { for (const y of [0.4, 1, 1.6]) k.box(f, 0, y, z, 0.12, 0.16, 3.8, TINT.milk); k.beam(f, [0, 0.4, z - 1.9], [0, 1.7, z + 1.9], 0.13, TINT.milk); }
      bike(k, k.ground(5, 10.4), TINT.blue);
      gallop(k, -40, 40, 14, (s, o) => hare(s, o, 1.1), 34, 0.6, 7);
    },
  },
  {
    name: 'Lilac tulips', at: 1200, clear: [[-37, 37, 9, 44]],
    build(k) { stripes(k, { from: -36, to: 36, side: 1, tints: [TINT.lilac, TINT.milk, TINT.brass, '#c58be0'] }); tubs(k, -6, 8.4, 3, TINT.lilac); person(k, k.ground(3, 8.6), 0, 0, { top: TINT.milk }); },
  },
  { name: 'Blue sail', at: 1290, build(k) { cruise(k, -70, 90, -31, (s, o) => sailboat(s, shift(o, 0, 0, 0, 0, 1.4), TINT.blue), 55, 0.4); for (const d of [-6, 8]) moored(k, d, -26, (s, o) => skiff(s, o, TINT.red), 0.6); } },
  {
    name: 'Tulip tractor', at: 1350, clear: [[-37, 37, 9, 44]],
    build(k) {
      stripes(k, { from: -36, to: 36, side: 1, near: 13, tints: [TINT.pink, TINT.red, TINT.milk, TINT.orange] });
      travel(k, line(-34, 40, 4, (d) => k.ground(d, 10.6).base), (s, o) => { tractor(s, o, TINT.blue); trailer(s, shift(o, 0, 0, 5.6), 'flowers'); }, (seconds) => loop(seconds, 26, 0.3), (object, seconds) => { object.position.y += Math.sin(seconds * 9) * 0.03; });
    },
  },
  { name: 'Little mill', at: 1440, clear: [[-37, 37, 9, 44]], build(k) { stripes(k, { from: -36, to: -6, side: 1, tints: [TINT.red, '#ff6f61', TINT.pink] }); stripes(k, { from: 9, to: 36, side: 1, tints: [TINT.red, '#ff6f61', TINT.pink] }); windmill(k, 0, 25, { size: 0.78, wall: TINT.brick, canvas: '#e9f3f6', shutters: TINT.blue, speed: 0.31 }); } },
  { name: 'Milk barge', at: 1540, build(k) { moored(k, 0, -24, (s, o) => barge(s, o, TINT.milk)); cruise(k, -60, 90, -44, (s, o) => barge(s, o, TINT.red, 'flowers'), 65, 0.4); } },
  { name: 'Flower cart', at: 1600, clear: [[-6, 6, 7, 16], [-42, 40, 16, 44]], build(k) { cart(k, k.ground(0, 10.5), '#6fc7ad', [TINT.red, TINT.pink, TINT.brass]); person(k, k.ground(3, 9.6), 0, 0, { top: TINT.blue, cheer: true }); stripes(k, { from: -36, to: 36, side: 1, near: 14, tints: [TINT.brass, TINT.milk, TINT.orange] }); } },
  { name: 'Hero mill', at: 1700, clear: [[-55, 45, 9, 46]], build(k) { stripes(k, { from: -48, to: -9, side: 1, tints: [TINT.red, TINT.brass, TINT.milk, TINT.lilac] }); stripes(k, { from: 9, to: 45, side: 1, tints: [TINT.red, TINT.brass, TINT.milk, TINT.lilac] }); windmill(k, 0, 25); crowd(k, -4, 8, 5, 0.5); } },
  { name: 'Mills across the water', at: 1760, clear: [[-60, 60, -170, -100]], build(k) { for (const [d, x] of [[-30, -112], [10, -124], [46, -110]]) windmill(k, d, x, { size: 0.9, wall: d > 0 ? TINT.milk : TINT.brick, speed: 0.4 }); } },
  { name: 'Twin sails', at: 1810, build(k) { cruise(k, -40, 60, -32, (s, o) => sailboat(s, shift(o, 0, 0, 0, 0, 1.3), TINT.red), 40, 0.3); cruise(k, -40, 60, -46, (s, o) => sailboat(s, o, TINT.blue), 52, 0.55); gulls(k, 10, 26, 14, 8); } },
  { name: 'Steel bridge', at: 1900, clear: [[-62, 62, -16, 16]], build(k) { steelBridge(k); cruise(k, -30, 60, 36, (s, o) => sailboat(s, o, TINT.brass), 44, 0.2); } },
  { name: 'Hay pyramid', at: 2010, clear: [[-8, 45, -34, -9]], build(k) { hayStack(k, 0, -15, 4); jumpers(k, -4, -10, 3); } },
  { name: 'Harvest', at: 2090, clear: [[-18, 14, -34, -16]], build(k) { combine(k, 0, -24); skein(k, -30, 24); } },
  { name: 'Grain barge', at: 2200, build(k) { cruise(k, -80, 90, 34, (s, o) => { barge(s, o, TINT.red); }, 60, 0.4); gallop(k, -40, 40, -11, (s, o) => hare(s, o, 1.2), 36, 0.6, 7); gulls(k, 0, 28, 6, 8); } },
  { name: 'Scarecrows', at: 2265, clear: [[-10, 10, -20, -8]], build(k) { [[-5, -11], [2, -13.5], [7, -10.5]].forEach(([d, x]) => scarecrow(k, k.ground(d, x))); cruise(k, -30, 80, 50, (s, o) => sailboat(s, o, TINT.red), 50, 0.4); } },
  { name: 'Red barn', at: 2340, clear: [[-14, 18, -36, -9]], build(k) { barn(k, k.ground(0, -23)); silo(k, k.ground(-12, -24), 0, 0); silo(k, k.ground(-18, -26), 0, 0, 2.6, 13); tractor(k, k.ground(10, -14, 0.5), TINT.leaf); } },
  { name: 'Launch', at: 2440, build(k) { cruise(k, -90, 90, 38, (s, o) => paddleSteamer(s, shift(o, 0, 0, 0, 0, 0.75)), 70, 0.45, 0.01); hayStack(k, 10, -20, 3); } },
  { name: 'Hay wagon', at: 2540, clear: [[-10, 12, -19, -8]], build(k) { travel(k, line(-50, 50, 4, (d) => k.ground(d, -12).base), (s, o) => { tractor(s, o); trailer(s, shift(o, 0, 0, 5.6), 'hay'); }, (seconds) => loop(seconds, 30, 0.45), (object, seconds) => { object.position.y += Math.sin(seconds * 8) * 0.03; }); crowd(k, -5, 6.4, 5, 0.8); } },
  ...[2650, 2750, 2850, 2950, 3050, 3150, 3250, 3350, 3450].map((at): Sight => ({ name: 'Railway', at, clear: [[-50, 50, -21, -11.5]], build: (k) => rails(k) })),
  { name: 'Signals', at: 2660, build(k) { semaphore(k, 0, -11.2); semaphore(k, 6, -21.5); person(k, k.ground(-3, 7), 0, 0, { top: TINT.orange, cheer: true }); herd(k, 10, 14, 4, 16); } },
  { name: 'Dairy barn', at: 2730, clear: [[-12, 12, 9, 28]], build(k) { barn(k, k.ground(0, 19), TINT.milk, TINT.brick); for (let i = 0; i < 6; i++) { const f = k.ground(-6 + i * 1.3, 10.5); k.pillar(f, 0, -0.1, 0, 0.32, 0.8, '#cfd9dc', 0.32, 8); k.pillar(f, 0, 0.7, 0, 0.32, 0.3, '#aebdc4', 0.16, 8); } beast(k, k.ground(9, 11, 1.2), 1.4, COW, { horns: true }); } },
  {
    name: 'Station', at: 2850, clear: [[-14, 14, -36, -19]],
    build(k) {
      townHouse(k, k.ground(0, -28), TINT.brick, { w: 9, h: 6, roof: TINT.slate, shutters: TINT.milk });
      spire(k, k.ground(7, -29), 0, 0, 3, 9, TINT.brick, TINT.slate);
      for (let d = -12; d < 12; d += 3) { const f = k.along(d, -21, 1), g = k.along(d + 3, -21, 1); link(k, f, g, 1.4, TINT.stone); }
      awning(k, shift(k.ground(0, -21.6), 0, 1.2, 0), 2.4, 16, 3.2, TINT.red);
      for (let i = 0; i < 7; i++) {
        const f = k.ground(-6 + i * 2, -20.9);
        // On top of the platform, which is level with the road and not with the land.
        person(k, f, 0, 0, { top: TEAM[i], cheer: i % 3 === 0, y: k.along(-6 + i * 2, -21, 1.7).y - f.base.y });
      }
    },
  },
  { name: 'Calves', at: 2905, clear: [[-10, 10, 8, 20]], build(k) { herd(k, 0, 12, 5, 14, 1); gallop(k, -40, 40, 9.4, (s, o) => beast(s, o, 1, { body: '#b8693b', patch: '#fff0d6' })); } },
  { name: 'South gallery', at: 2960, clear: [[-15, 15, -24, -9]], build: (k) => gallery(k) },
  { name: 'Valley express', at: 3100, build: express },
  { name: 'Black and white herd', at: 3190, clear: [[-25, 25, 5.8, 7]], build(k) { herd(k, 0, 12, 8, 34, 1.4, [COW]); fence(k, -24, 24); } },
  { name: 'North gallery', at: 3240, clear: [[-15, 15, -24, -9]], build: (k) => gallery(k, TINT.slate) },
  {
    name: 'Water tower', at: 3350, clear: [[-6, 6, -32, -20]],
    build(k) {
      const f = k.ground(0, -25);
      for (const u of [-1, 1]) for (const v of [-1, 1]) { k.beam(f, [u * 3.2, -2, v * 3.2], [u * 2.5, 10, v * 2.5], 0.4, TINT.milk); k.beam(f, [u * 3, 1, v * 3], [-u * 2.6, 8.5, v * 2.6], 0.16, TINT.red); k.beam(f, [u * 3, 1, v * 3], [u * 2.6, 8.5, -v * 2.6], 0.16, TINT.red); }
      k.pillar(f, 0, 10, 0, 4, 4.2, TINT.blue, 4, 12);
      for (const y of [10.4, 13.6]) k.pillar(f, 0, y, 0, 4.06, 0.3, TINT.brass, 4.06, 12, false);
      k.pillar(f, 0, 14.2, 0, 4.4, 2.6, '#c7d2d6', 0.1, 12);
      herd(k, 0, 16, 3, 12, 1.4);
    },
  },
  {
    name: 'Milk truck', at: 3470, clear: [[-10, 12, 9, 26]],
    build(k) {
      const f = k.ground(-2, 13, 0.2);
      k.box(f, 0, 0.7, -2.6, 2.2, 1.9, 1.7, TINT.red); k.box(f, 0, 1.7, -2.65, 2.24, 0.75, 1.4, TINT.glass); k.box(f, 0, 0.6, 0.5, 2, 0.3, 5, TINT.dark);
      k.pillar((x, y, z) => f(x, 1.9 + z, -1.6 + y), 0, 0, 0, 1.1, 4.6, TINT.milk, 1.1, 12);
      for (const z of [-0.6, 1.2]) k.pillar((x, y, u) => f(x, 1.9 + u, z + y), 0, 0, 0, 1.13, 0.2, TINT.blue, 1.13, 12, false);
      for (const x of [-1, 1]) for (const z of [-2.5, 1, 2.2]) wheel(k, f, x, 0.5, z, 0.55, undefined, TINT.milk, 0.3);
      hayStack(k, 12, 17, 0);
    },
  },
  { name: 'Lambs', at: 3560, build(k) { for (let i = 0; i < 9; i++) sheep(k, shift(k.ground(-12 + i * 3, -10 - k.random() * 8, k.random() * 6), 0, 0, 0, 0, i % 3 ? 1.15 : 0.7), i === 4); gallop(k, -30, 40, -8.2, (s, o) => { sheep(s, shift(o, 0, 0, 0, 0, 0.65)); sheep(s, shift(o, -0.8, 0, 1.6, 0, 0.65)); }, 30, 0.5, 8); } },
  { name: 'Flower barge', at: 3650, build(k) { cruise(k, -70, 90, 34, (s, o) => barge(s, o, TINT.brass, 'flowers'), 55, 0.4); gulls(k, 5, 32, 9, 7); } },
  { name: 'Collie', at: 3860, clear: [[-28, 28, -8, -5.4]], build(k) { fence(k, -27, 27, -6.2); gallop(k, -45, 60, -8, (s, o) => dog(s, shift(o, 0, 0, 0, 0, 1.4)), 26, 0.3, 11); for (let i = 0; i < 10; i++) sheep(k, k.ground(-15 + i * 3.4, -12 - k.random() * 9, k.random() * 6)); } },
  {
    name: 'Boathouse', at: 3990, clear: [[-10, 10, 12, 40]],
    build(k) {
      const f = k.afloat(0, 32);
      platform(k, f, 10, 13, 1); k.box(f, 1, 1, 0, 7, 4.4, 11, TINT.red); k.roof(f, 1, 5.4, 0, 8.4, 3.4, 12, TINT.slate, TINT.red, 'z');
      k.box(f, 1, 1, 5.55, 4, 3.6, 0.1, TINT.dark); for (const x of [-1.1, 3.1]) k.box(f, x, 1, 5.6, 0.3, 3.8, 0.2, TINT.milk);
      moored(k, -12, 29, (s, o) => skiff(s, o, TINT.blue), 0.5); person(k, shift(f, -4, 1, 3), 0, 0, { top: TINT.brass, cheer: true });
    },
  },
  { name: 'Slate barn', at: 4090, clear: [[-12, 12, -32, -9]], build(k) { barn(k, k.ground(0, -22), '#5f8fa3', TINT.slate); const f = k.ground(4, -12); k.box(f, 0, 0, 0, 1, 0.7, 4, TINT.stone); k.box(f, 0, 0.7, 0, 0.8, 0.02, 3.7, TINT.sky); for (const z of [-1, 1.2]) beast(k, shift(f, -1.8, 0, z, Math.PI / 2), 1.35, COW, { graze: true, horns: true }); } },
  { name: 'Duck parade', at: 4180, build(k) { travel(k, line(-30, 40, 4, (d) => k.ground(d, 8).base), (s, o) => { for (let i = 0; i < 7; i++) { const g = shift(o, Math.sin(i) * 0.2, 0, i * 1.1, 0, i ? 0.55 : 1); s.ball(g, 0, 0.42, 0, 0.36, i ? TINT.brass : '#ffffff', 0.3, 7, 4); s.beam(g, [0, 0.5, -0.25], [0, 0.95, -0.35], 0.2, i ? TINT.brass : '#ffffff'); s.beam(g, [0, 0.95, -0.42], [0, 0.9, -0.75], 0.13, TINT.orange); } }, (seconds) => loop(seconds, 40, 0.4), (object, seconds) => { object.rotation.z = Math.sin(seconds * 7) * 0.08; }); cruise(k, -60, 80, 32, (s, o) => sailboat(s, o, TINT.pink), 48, 0.3); } },
  { name: 'Shepherd', at: 4270, clear: [[-6, 6, 7, 14]], build(k) { const f = k.ground(0, 9); person(k, f, 0, 0, { top: TINT.leaf, hair: TINT.straw }); k.beam(f, [-0.3, 0, 0.4], [-0.3, 2.1, 0.4], 0.07, TINT.wood); for (const d of [2, 3.6, -2]) sheep(k, shift(k.ground(d, 9.5, d), 0, 0, 0, 0, 0.75)); plant(k, 5, 13, 'willow', 9); gallop(k, -30, 50, -12, (s, o) => beast(s, o, 1.6, { body: '#e9dcc4' }, { mane: '#fffaf0', neck: 0.42 }), 32); } },
];
