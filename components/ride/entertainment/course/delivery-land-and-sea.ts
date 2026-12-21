import type { CourseMap, Side, Sight } from './land';
import type { Kit } from './kit';
import type { Mood } from './mood';
import { abacus, bookStacks, erasers, farBooks, glidingPlane, inkBottle, lamp, lapGate, pencilCase, pencilMug, popUpBook, stationery, windUpChick, wireFish } from './delivery-desk';
import { babyAndOrange, crocodile, eggHill, nest, pterosaurs, sauropod, snappingFlower, toastStegosaur, umbrellaFerns, undergrowth } from './delivery-dinosaurs';
import { clam, divingHelmet, jellies, libraryWhale, octopus, reef, ribArches, submarine, sunkenStacks, wreckedShelf } from './delivery-library';

export const deskMood: Mood = {
  sky: [[0, '#549fe5'], [0.43, '#99dafa'], [0.76, '#ffe4ad'], [1, '#fff1ce']],
  sun: { disc: '#fff9dc', glow: ['#fff9dc', '#ffe4ad73', '#ffe4ad00'] },
  clouds: 'puffs',
  horizon: 'hills',
  ridges: ['#eec3a0', '#d9a07c', '#b97a62'],
  haze: ['#f7d9b5', '#b99788'],
  water: ['#236cac', '#75c4d9', '#e5ffff'],
  glitter: '#ffd581',
  fog: '#e6ceb5',
  density: 0.0065,
  light: { sun: '#ffe2b3', strength: 2.45, above: '#fff8e9', below: '#d69173', fill: 1.8 },
};
export const libraryMood: Mood = {
  sky: [[0, '#9fffe6'], [0.43, '#38cacd'], [0.76, '#137499'], [1, '#123d69']],
  sun: { disc: '#d8fff3', glow: ['#d8fff3', '#9fffe673', '#9fffe600'] },
  clouds: 'streaks',
  horizon: 'none',
  haze: ['#287993', '#155b7c'],
  water: ['#074462', '#11849c', '#74ffdc'],
  glitter: '#84ffe7',
  fog: '#247d93',
  density: 0.0078,
  light: { sun: '#a1ffed', strength: 2.05, above: '#b4f9ff', below: '#427aad', fill: 2.05 },
};
export const breakfastMood: Mood = {
  sky: [[0, '#458fc6'], [0.43, '#8bdbd0'], [0.76, '#ffe493'], [1, '#fff4c7']],
  sun: { disc: '#fffad6', glow: ['#fffad6', '#ffe49373', '#ffe49300'] },
  clouds: 'puffs',
  horizon: 'peaks',
  haze: ['#eddca3', '#78a88b'],
  water: ['#216b66', '#67b79b', '#c9ffd7'],
  glitter: '#ffe893',
  fog: '#b3cc9d',
  density: 0.0068,
  light: { sun: '#fff1bb', strength: 2.6, above: '#fffbe1', below: '#9db569', fill: 1.65 },
};

const reefGrass = ['#37bda0', '#94e4c2'], valleyGrass = ['#a3ca47', '#e9dc74', '#5ba852'];
const desk: { left: Side; right: Side } = {
  left: { land: [[6.5, 0], [21, 0.3], [35, 2], [58, 2], [75, 14], [140, 9], [200, 26]], tints: ['#e4b675', '#cd895b', '#966054'], grass: [] },
  right: { land: [[6.5, 0], [27, 0], [45, -2], [75, 5], [100, 19], [140, 6], [200, 15]], tints: ['#eac58a', '#d99964', '#ac7160'], grass: [] },
};
const areas: CourseMap['areas'] = [
  { name: 'The desk', from: 0, blend: 60, posts: false, mood: deskMood, ...desk },
  {
    name: 'The drowned library', from: 900, blend: 60, posts: false, mood: libraryMood,
    left: { land: [[6.5, 0], [16, -0.5], [21, -3, 'water'], [58, -5, 'water'], [75, 3, 'water'], [100, 9], [140, 2], [200, 23]], tints: ['#6cc7b0', '#2f8791', '#245674'], grass: reefGrass },
    right: { land: [[6.5, 0.2], [21, 1], [35, 6], [45, 3], [75, 21], [100, 4], [140, 29], [200, 13]], tints: ['#7ccfba', '#3f9a9c', '#3b4f8c'], grass: reefGrass },
  },
  {
    name: 'Breakfast valley', from: 1800, blend: 60, posts: false, mood: breakfastMood,
    left: {
      land: [[6.5, 0], [21, 0.5], [35, 5], [58, 18], [75, 9], [100, 26], [140, 17], [200, 41]], tints: ['#bfd760', '#7ba544', '#3e7355'], grass: valleyGrass,
      woods: [{ kinds: ['oak', 'willow'], count: 9, between: [34, 85], height: [9, 18] }],
    },
    right: {
      land: [[6.5, 0], [16, -0.4], [27, -3, 'water'], [45, -4, 'water'], [58, 2, 'water'], [75, 4], [100, 16], [140, 9], [200, 25]], tints: ['#d8d66c', '#96b84c', '#497a57'], grass: valleyGrass,
      woods: [{ kinds: ['willow'], count: 6, between: [67, 95], height: [7, 14] }],
    },
  },
];

/** A landmark `x` metres out (negative is left), with nothing growing around it. */
const beside = (at: number, x: number, name: string, build: (k: Kit, x: number) => void, long = 9, wide = 9): Sight => ({
  name, at, clear: [[-long, long, x - wide, x + wide]], build: (k) => build(k, x),
});
const pair = (at: number, x: number, name: string, build: (k: Kit) => void, long = 9, wide = 8): Sight => ({
  name, at, clear: [[-long, long, -x - wide, -x + wide], [-long, long, x - wide, x + wide]], build,
});
const landmarks: Sight[] = [
  pair(0, 11, 'Lap line ruler', lapGate, 5, 4),
  beside(45, 17, 'Pencil case', pencilCase),
  beside(48, -15, 'Erasers', erasers, 5, 5),
  beside(150, -24, 'Desk lamp', lamp, 9, 14),
  beside(260, 19, 'Pencil mug', pencilMug),
  beside(365, -16, 'Wind-up chick', windUpChick),
  pair(475, 18, 'Stacks of books', (k) => bookStacks(k, 18)),
  { name: 'Paper plane', at: 478, build: glidingPlane },
  beside(585, 23, 'Abacus', abacus, 6, 10),
  beside(705, -20, 'Ink bottle', inkBottle, 13, 11),
  pair(830, 16, 'Pop-up sea', popUpBook, 14, 10),
  pair(890, 16, 'Paper fish', (k) => { wireFish(k, -16); wireFish(k, 16); }),
  beside(970, 20, 'Clam', clam, 10, 10),
  beside(1080, -32, 'Submarine', submarine),
  pair(1190, 20, 'Jellyfish', jellies, 6, 4),
  beside(1310, 16, 'Library whale', libraryWhale, 5, 5),
  beside(1430, 22, 'Diving helmet', divingHelmet, 10, 10),
  beside(1540, -34, 'Wrecked bookshelf', wreckedShelf, 8, 14),
  beside(1650, 18, 'Reading octopus', octopus, 10, 9),
  pair(1770, 15, 'Rib arches', ribArches, 16, 4),
  beside(1860, -23, 'Pancake sauropod', sauropod, 13, 13),
  beside(1960, 32, 'Crocodile', crocodile, 9, 12),
  beside(2070, -17, 'Nest', nest),
  { name: 'Pterosaurs', at: 2180, build: pterosaurs },
  beside(2300, -26, 'Toast stegosaur', toastStegosaur, 12, 14),
  beside(2410, 14.5, 'Baby dinosaur', babyAndOrange, 10, 6),
  beside(2520, -20, 'Snapping flower', snappingFlower, 9, 9),
  pair(2640, 18, 'Umbrella ferns', umbrellaFerns, 18, 8),
];

const taken = (at: number, x: number) => landmarks.some((sight) => (sight.clear ?? []).some(([from, to, left, right]) =>
  at > sight.at + from - 5 && at < sight.at + to + 5 && x > left - 3 && x < right + 3));
type Cluster = (k: Kit, x: number, scale: number) => void;
/** Small clusters along both sides, wherever no landmark stands. Spots run from near to far, negative on the left. */
function fringe(name: string, from: number, to: number, build: Cluster, spots: ReadonlyArray<readonly [near: number, far: number]>, step: number, scale = 1): Sight[] {
  const found: Sight[] = [];
  for (let i = 0; from + i * step < to; i++) {
    const at = from + i * step, [near, far] = spots[i % spots.length];
    const x = near + (far - near) * ((i * 0.37) % 1), size = scale * (0.85 + 0.4 * ((i * 0.61) % 1));
    if (!taken(at, x)) found.push({ name, at, clear: [[-3 * size, 3 * size, x - 3 * size, x + 3 * size]], build: (k) => build(k, x, size) });
  }
  return found;
}
const backdrop = (name: string, build: (k: Kit, x: number) => void, places: ReadonlyArray<readonly [at: number, x: number]>): Sight[] =>
  places.map(([at, x]) => ({ name, at, clear: [[-34, 34, x - 12, x + 12]], build: (k) => build(k, x) }));

/** Worlds 1 to 3: the desk, the drowned library and Breakfast valley. */
export const landAndSea: CourseMap = {
  areas,
  sights: [
    ...landmarks,
    ...fringe('Stationery', 18, 880, stationery, [[-14, -22], [14, 23]], 17),
    ...fringe('Large stationery', 32, 860, stationery, [[-34, -50], [32, 46]], 26, 2.2),
    ...fringe('Reef', 916, 1790, reef, [[-13, -15], [14, 27]], 17),
    ...fringe('Large reef', 940, 1770, reef, [[34, 52], [-30, -44]], 28, 2),
    ...fringe('Undergrowth', 1816, 2690, undergrowth, [[-14, -25], [13, 15]], 17),
    ...fringe('Large undergrowth', 1835, 2680, undergrowth, [[-30, -44], [-36, -52]], 30, 2),
    ...backdrop('Bookshelf mountains', farBooks, [[110, 78], [240, -80], [400, 82], [540, -78], [680, 80], [790, -84]]),
    ...backdrop('Sunken stacks', sunkenStacks, [[1010, 74], [1150, -92], [1260, 78], [1380, -90], [1580, 76], [1690, -90]]),
    ...backdrop('Egg hills', eggHill, [[1900, 108], [2050, -100], [2230, 104], [2380, -104], [2560, 106], [2680, -98]]),
  ],
};
