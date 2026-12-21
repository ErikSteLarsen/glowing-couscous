import type { Kit } from './kit';
import type { Sight } from './land';
import { hue } from './lakeside-parts';
import { fence, rowBoat } from './lakeside-village';
import { sheep, terraceWalls } from './lakeside-nature';
import { beehives, cliff, coverSights, gear, hayRack, juniper, outcrop, pool, stump, type Cover, type Stretch } from './lakeside-plants';

const purple: Cover = { plant: 'heather', tints: ['#7d4560', '#a35a75', '#8f5068', '#c07a86'] };
const rust: Cover = { plant: 'heather', tints: ['#a5472f', '#c8633a', '#8a4433'] };
const moss: Cover = { plant: 'heather', tints: ['#6f7b3d', '#8b9448', '#5b6d3e'] };
const ferns: Cover = { plant: 'fern', tints: ['#8a9440', '#c08f38', '#a86a32'] };
const reeds: Cover = { plant: 'grass', tints: ['#b59a4e', '#d8bd6c', '#8f8d48'], size: 1.5 };
const hay: Cover = { plant: 'grass', tints: ['#e0b95a', '#f0cf7c', '#b98f3e'] };
const green: Cover = { plant: 'grass', tints: ['#7f8f3f', '#98a348', '#6b7d3c'], size: 0.8 };
const asters: Cover = { plant: 'flower', tints: ['#fff0cf', '#f4d4b0', '#ffffff'] };
const poppies: Cover = { plant: 'flower', tints: ['#e2472f', '#f0743c', '#ffc448'] };
const bells: Cover = { plant: 'flower', tints: ['#8469a8', '#a98bc4', '#6c62a0'] };
const cotton: Cover = { plant: 'cotton', tints: ['#fff6e2', '#f3e6cc'] };
const stones: Cover = { plant: 'rock', tints: ['#79696c'] };

const stretches: Stretch[] = [
  { name: 'Quay flowers', from: 0, to: 1150, side: 1, covers: [asters, green, bells, hay, moss], drifts: 8 },
  { name: 'Shore grass', from: 0, to: 1150, side: -1, covers: [reeds, hay, asters, reeds, poppies], drifts: 8, between: [5, 19] },
  { name: 'Hollow ferns', from: 1200, to: 2150, side: 1, covers: [ferns, moss, green], drifts: 4 },
  { name: 'Hollow ferns', from: 1200, to: 2150, side: -1, covers: [ferns, moss, bells], drifts: 4, between: [4.8, 20] },
  { name: 'Causeway thrift', from: 2150, to: 2250, side: -1, covers: [reeds, hay], drifts: 6, between: [4.6, 7] },
  { name: 'Causeway thrift', from: 2150, to: 2250, side: 1, covers: [reeds, hay], drifts: 6, between: [4.6, 7] },
  { name: 'Cove reeds', from: 2550, to: 2700, side: -1, covers: [reeds, purple, moss], drifts: 9, between: [4.6, 9] },
  { name: 'Cove reeds', from: 2550, to: 2700, side: 1, covers: [reeds, purple, hay], drifts: 9, between: [4.6, 9] },
  { name: 'Ember bracken', from: 2700, to: 3250, side: -1, covers: [ferns, purple, moss, ferns, stones], drifts: 12, between: [4.8, 40] },
  { name: 'Ember meadow', from: 2700, to: 3250, side: 1, covers: [hay, asters, green, bells, stones], drifts: 10, between: [4.8, 28] },
  { name: 'Gorge floor', from: 3250, to: 3850, side: -1, covers: [ferns, moss, stones, purple], drifts: 9, between: [4.8, 13] },
  { name: 'Gorge floor', from: 3250, to: 3850, side: 1, covers: [ferns, moss, stones, green], drifts: 9, between: [4.8, 16] },
  { name: 'Mill meadow', from: 3850, to: 4400, side: -1, covers: [green, asters, bells, poppies], drifts: 7 },
  { name: 'Mill gardens', from: 3850, to: 4400, side: 1, covers: [hay, poppies, asters, moss], drifts: 7 },
  { name: 'Terrace grass', from: 4400, to: 5250, side: -1, covers: [hay, green, asters], drifts: 7, between: [4.8, 20] },
  { name: 'Orchard bank', from: 4400, to: 5250, side: 1, covers: [hay, rust, moss, poppies, stones], drifts: 10, between: [4.8, 34] },
  { name: 'Ridge heather', from: 5250, to: 6050, side: -1, covers: [purple, purple, moss, cotton, stones], drifts: 11, between: [4.8, 34] },
  { name: 'Ridge heather', from: 5250, to: 6050, side: 1, covers: [purple, rust, hay, purple, stones], drifts: 12, between: [4.8, 40] },
  { name: 'Saddle cotton grass', from: 6050, to: 6850, side: -1, covers: [cotton, moss, purple, stones], drifts: 8, between: [4.8, 36] },
  { name: 'Saddle lichen', from: 6050, to: 6850, side: 1, covers: [moss, cotton, hay, purple, stones], drifts: 8, between: [4.8, 36] },
  { name: 'Shed bank', from: 6850, to: 7050, side: -1, covers: [hay, moss, purple], between: [4.8, 18] },
  { name: 'Shed foot', from: 6850, to: 7050, side: 1, covers: [moss, hay, purple], between: [4.6, 9] },
  { name: 'Shed bank', from: 7250, to: 7650, side: -1, covers: [hay, moss, ferns, stones], between: [4.8, 24] },
  { name: 'Shed foot', from: 7250, to: 7650, side: 1, covers: [moss, ferns, hay], between: [4.6, 9] },
  { name: 'Forest floor', from: 7650, to: 8650, side: -1, covers: [ferns, moss], drifts: 3, between: [5, 24] },
  { name: 'Forest floor', from: 7650, to: 8650, side: 1, covers: [ferns, rust, moss], drifts: 3, between: [5, 24] },
  { name: 'Barley', from: 8650, to: 9750, side: -1, covers: [hay, poppies, hay, asters, green], drifts: 11, between: [4.8, 32] },
  { name: 'Fjord meadow', from: 8650, to: 9750, side: 1, covers: [green, asters, bells, poppies], drifts: 9, between: [4.8, 34] },
  { name: 'Cape thrift', from: 9750, to: 10950, side: -1, covers: [reeds, purple, hay, rust], drifts: 9, between: [4.6, 11] },
  { name: 'Russet moor', from: 9750, to: 10350, side: 1, covers: [rust, purple, hay, moss, stones], drifts: 19, between: [4.8, 38] },
  { name: 'Purple moor', from: 10350, to: 10950, side: 1, covers: [purple, moss, purple, cotton, hay, stones], drifts: 18, between: [4.8, 38] },
  { name: 'Home reeds', from: 10950, to: 12000, side: -1, covers: [reeds, asters, green, hay], drifts: 8, between: [5, 22] },
  { name: 'Home flowers', from: 10950, to: 12000, side: 1, covers: [green, poppies, asters, hay], drifts: 9, between: [4.8, 32] },
];

/** A small thing beside the road, `x` metres out, with the trees kept off it. */
function spot(name: string, at: number, x: number, room: number, build: (k: Kit) => void): Sight {
  return { name, at, clear: [[-room, room, x - room, x + room]], build };
}
const wall = (at: number, x: number, half = 15) => spot('Dry-stone wall', at, x, 2, (k) => terraceWalls(k, { side: Math.sign(x), from: -half, to: half, x: Math.abs(x), h: 1.1 }));
const junipers = (at: number, x: number) => spot('Junipers', at, x, 4, (k) => { for (let i = 0; i < 4; i++) juniper(k, i * 2.6 - 4, x + Math.sign(x) * (i % 2) * 2.5, 1.5 + k.random() * 1.6); });
const rocks = (at: number, x: number, size = 1) => spot('Bare rock', at, x, 4, (k) => { outcrop(k, 0, x, size); outcrop(k, 5, x + Math.sign(x) * 3, size * 0.6); });
const fishing = (at: number, x: number) => spot('Fishing gear', at, x, 3, (k) => gear(k, 0, x));
const boat = (at: number, x: number, tint: string) => spot('Boat ashore', at, x, 4, (k) => rowBoat(k, k.ground(0, x, 0.9), tint));
const hayRacks = (at: number, x: number) => spot('Hay racks', at, x, 7, (k) => { for (let i = 0; i < 3; i++) hayRack(k, i * 3 - 3, x + Math.sign(x) * i * 4.5, 11); });
const stumps = (at: number, x: number) => spot('Stumps', at, x, 3, (k) => { stump(k, 0, x); stump(k, 3, x + Math.sign(x) * 1.6, 0.42); });
const hives = (at: number, x: number, count = 4) => spot('Beehives', at, x, 4, (k) => beehives(k, 0, x, count));
const flockOf = (at: number, x: number, count = 6) => spot('Sheep', at, x, 5, (k) => sheep(k, 0, x, count));
const waterhole = (at: number, x: number, r = 3) => spot('Mountain pool', at, x, r + 2, (k) => pool(k, 0, x, r));

const details: Sight[] = [
  wall(125, 11), fishing(305, -9), hives(332, 12), wall(415, 13, 18), boat(428, -11, hue.gold), fishing(448, 9.5), flockOf(575, 13), fishing(590, -9.5),
  hives(815, 11.5), wall(805, 15, 16), boat(935, -12, hue.scarlet), flockOf(945, 14), fishing(1175, -10),
  boat(2655, 9.5, hue.scarlet), stumps(2790, -9.5), rocks(2820, -15, 1.1), wall(2820, 12, 14), stumps(2945, -11), junipers(2960, 12), flockOf(2935, 14, 5), rocks(3065, -13, 1.2), fishing(3075, 13), hayRacks(3185, 14), stumps(3195, -9),
  waterhole(3585, 10.5, 2.2), hives(3940, 12), hayRacks(4320, -15), wall(4325, 12.5, 18), hives(4500, 11.5),
  wall(4640, 12, 18), flockOf(4715, 14, 6), hayRacks(4835, 14), wall(4905, 14, 20), junipers(5050, 14), stumps(5140, 11),
  junipers(5262, -11), rocks(5345, 13, 1.2), junipers(5372, 13), rocks(5450, 13, 1.4), junipers(5475, 12), waterhole(5555, 11, 2.4), flockOf(5560, -12, 5), rocks(5660, 12, 1.1), junipers(5745, 13),
  rocks(6290, 13, 1.2), waterhole(6390, 12, 2.8), junipers(6415, -12), rocks(6500, 14, 1.3), waterhole(6510, -14, 3.4), junipers(6595, 11), rocks(6620, -13, 1.3), waterhole(6735, 12, 2.6), junipers(6745, -11), rocks(6840, -11),
  rocks(6950, -12), junipers(7370, -12), stumps(7490, -11),
  hives(8695, 13), hayRacks(8712, -15), flockOf(8800, 14, 7), hayRacks(8840, -16), wall(8930, 13, 18), hayRacks(8950, -15), hives(9060, -12, 5), flockOf(9060, 14, 8), wall(9105, -13, 18), hayRacks(9160, 15), flockOf(9165, -14, 6), wall(9205, 12, 18), hayRacks(9320, -15), hives(9315, 12), flockOf(9430, 15, 7), wall(9420, -12, 20), hayRacks(9560, -16), wall(9570, 13, 18), hives(9690, -11, 5), hayRacks(9700, 15),
  rocks(9830, 13, 1.3), junipers(9860, 12), waterhole(9925, 11, 2.4), stumps(10040, 11), rocks(10125, 13, 1.4), junipers(10150, 11.5), flockOf(10190, 13, 7), wall(10225, 14, 18), rocks(10335, 14, 1.5), junipers(10350, 12), waterhole(10385, 12, 3), boat(10440, -8.5, hue.gold), flockOf(10445, 14, 7), rocks(10480, 12, 1.1), junipers(10570, 13), rocks(10590, 14, 1.4), wall(10630, 13, 18), waterhole(10680, 12, 2.6), junipers(10710, 12), rocks(10835, 13, 1.5), junipers(10860, 12), flockOf(10885, 14, 6), fishing(10990, 11),
  hives(11090, 12), wall(11130, 14, 18), boat(11225, -13, hue.scarlet), hayRacks(11240, 15), fishing(11255, -10), flockOf(11395, 14, 6), wall(11480, 13, 18), fishing(11490, -10), hives(11605, 12), hayRacks(11640, 15), wall(11720, -13, 14), flockOf(11720, 14, 5),
  { name: 'Pasture rail', at: 9010, clear: [[-14, 14, 9, 10]], build: (k) => fence(k, { from: -14, to: 14, x: 9.4, tint: '#8b5a3c' }) },
];

const steps = (from: number, to: number) => Array.from({ length: Math.round((to - from) / 50) }, (_, i) => from + 25 + i * 50);
const cliffs: Sight[] = [
  ...steps(3250, 3850).map((at) => cliff(at, 1, { low: 2.5, high: 25, between: [15.5, 27], count: 12, gaps: [[3414, 3426], [3499, 3521]] })),
  ...steps(3250, 3800).map((at) => cliff(at, -1, { low: 3, high: 15, between: [12, 21], depth: 1.3, count: 7 })),
  ...steps(5250, 6050).map((at) => cliff(at, 1, { low: 3, high: 17, between: [16, 35], depth: 1.4, count: 5 })),
  ...[...steps(6850, 7050), ...steps(7250, 7600)].map((at) => cliff(at, 1, { low: 3.5, high: 17, between: [9, 16], depth: 0.9, gaps: [[7434, 7446]] })),
];

/** What grows and lies between the landmarks. */
export const groundSights = (landmarks: readonly Sight[]): Sight[] => [...coverSights(stretches, [...landmarks, ...details]), ...details, ...cliffs];
