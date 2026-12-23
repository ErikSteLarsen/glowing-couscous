import type { Area } from './land';
import type { Mood } from './mood';

type Plate = {
  sky: readonly [string, string, string, string];
  sun?: { disc: string; height: number };
  clouds: Mood['clouds']; horizon: Mood['horizon']; ridges?: readonly string[];
  fog: string; density: number; light: Mood['light'];
  water: readonly [near: string, far: string, foam: string]; glitter: string;
};
/** Haze and halo follow from the sky and the water. */
function plate({ sky, sun, water, ...rest }: Plate): Mood {
  return {
    ...rest,
    water,
    sky: [[0, sky[0]], [0.43, sky[1]], [0.76, sky[2]], [1, sky[3]]],
    sun: sun && { disc: sun.disc, height: sun.height, glow: [sun.disc, `${sky[2]}73`, `${sky[2]}00`] },
    haze: [sky[3], water[1]],
  };
}
const dawn = plate({
  sky: ['#386c91', '#84b6c5', '#f8bf92', '#ffeac6'], sun: { disc: '#fff3ce', height: 118 }, clouds: 'streaks', horizon: 'hills',
  ridges: ['#d9b3a2', '#b79a97', '#8d8890'],
  fog: '#e5c6aa', density: 0.0062, light: { sun: '#ffd7a1', strength: 2.35, above: '#ebf6ff', below: '#c18d70', fill: 1.7 },
  water: ['#226979', '#72a9ae', '#e4f2dc'], glitter: '#ffd588',
});
const noon = plate({
  sky: ['#316992', '#76afc6', '#eacba2', '#ffe3b6'], sun: { disc: '#fffbe7', height: 295 }, clouds: 'none', horizon: 'hills',
  ridges: ['#e6c49a', '#d3a878', '#bd8e63'],
  fog: '#e8c397', density: 0.0054, light: { sun: '#ffe3af', strength: 2.85, above: '#e4f3ff', below: '#db995e', fill: 1.6 },
  water: ['#296875', '#81a599', '#daddb2'], glitter: '#ffe6a8',
});
const mist = plate({
  sky: ['#50757d', '#8eacaa', '#c4cfc0', '#e1dbbe'], clouds: 'streaks', horizon: 'hills',
  ridges: ['#a9bdb4', '#86a29b', '#628480'],
  fog: '#bed0c5', density: 0.0072, light: { sun: '#fff1cb', strength: 1.45, above: '#e1f3f4', below: '#78937a', fill: 2 },
  water: ['#245659', '#7fa495', '#d6e4ce'], glitter: '#ece4bc',
});
const marineFog = plate({
  sky: ['#477696', '#96bbc7', '#d2dad1', '#f7e2bc'], sun: { disc: '#fff7db', height: 164 }, clouds: 'streaks', horizon: 'hills',
  ridges: ['#b3c3c1', '#93a7a2', '#7a8c80'],
  fog: '#bfd1d1', density: 0.0068, light: { sun: '#ffe2bc', strength: 2.15, above: '#e8f6ff', below: '#829397', fill: 1.8 },
  water: ['#164b63', '#528493', '#cde6de'], glitter: '#ffdc98',
});
const lateAfternoon = plate({
  sky: ['#3d6485', '#988998', '#f2a278', '#ffd7a4'], sun: { disc: '#fff1be', height: 104 }, clouds: 'none', horizon: 'none',
  fog: '#db987a', density: 0.0068, light: { sun: '#ffc389', strength: 2.55, above: '#ffe3d4', below: '#ab6256', fill: 1.7 },
  water: ['#415661', '#94796c', '#ffdcaf'], glitter: '#ffc778',
});

const ROSE = ['#c78968', '#a65645', '#763f43'] as const, ROSE_RIGHT = ['#e2a07a', '#c57156', '#82454b'] as const;
const bare = { grass: [] };

export const westAreas: Area[] = [
  {
    name: 'Lisbon', from: 0, mood: dawn, posts: false, kerb: '#b8a890',
    left: { land: [[27, 0], [45, 3], [75, 16], [100, 14], [200, 39]], tints: ['#dcc3a0', '#c59372', '#946d60'], ...bare, woods: [{ kinds: ['oak', 'poplar'], count: 5, between: [78, 130], height: [6, 10] }] },
    right: { land: [[12, 0], [21, -4, 'water'], [75, -6, 'water'], [140, 5, 'water'], [200, 19, 'water']], tints: ['#ceb897', '#b49777', '#718d84'], ...bare },
  },
  {
    name: 'Giza', from: 900, mood: noon, posts: false,
    left: { land: [[35, 0], [58, 3], [100, 3], [140, 16], [200, 11]], tints: ['#e4ba81', '#c99357', '#a27358'], ...bare },
    right: { land: [[27, 1], [75, 1], [100, 5], [140, 2], [200, 23]], tints: ['#eac58f', '#d2a369', '#b88562'], ...bare },
  },
  {
    name: 'Kyoto', from: 1800, mood: mist, posts: false, kerb: '#a9a89a',
    left: { land: [[21, 0], [35, 4], [58, 6], [100, 25], [200, 54]], tints: ['#839475', '#53765d', '#365656'], grass: ['#8aa06f', '#5f8262'], woods: [{ kinds: ['pine'], count: 9, between: [34, 75], height: [8, 14] }, { kinds: ['maple', 'oak', 'oak'], count: 3, between: [30, 60], height: [5, 8] }] },
    right: { land: [[45, 0], [58, -4, 'water'], [75, -4, 'water'], [100, 7], [200, 32]], tints: ['#98a27c', '#698365', '#45675f'], grass: ['#98a67a', '#6f8c69'], woods: [{ kinds: ['pine', 'oak'], count: 5, between: [32, 44], height: [6, 10] }, { kinds: ['pine'], count: 6, between: [92, 150], height: [8, 14] }] },
  },
  {
    name: 'San Francisco Bay', from: 2700, mood: marineFog, posts: false,
    left: { land: [[12, 0], [21, -5, 'water'], [75, -6, 'water'], [100, 9, 'water'], [140, 43, 'water'], [200, 31, 'water']], tints: ['#a29473', '#92805f', '#745b48'], grass: ['#b5a06d', '#8f8a62'], woods: [{ kinds: ['hedge', 'hedge', 'pine'], count: 22, between: [92, 150], height: [2, 5] }] },
    right: { land: [[12, 0], [21, -5, 'water'], [100, -6, 'water'], [140, 4, 'water'], [200, 23, 'water']], tints: ['#b29f77', '#807a65', '#5c7376'], grass: ['#b5a06d', '#8f8a62'] },
  },
  {
    name: 'Golden Gate', from: 2890, mood: marineFog, posts: false, blend: 14, kerb: '#9a978d', bridge: '#aaa79c', landings: [2890, 3470],
    left: { land: [[6.5, 0], [9, -5, 'water'], [75, -6, 'water'], [100, 9, 'water'], [140, 43, 'water'], [200, 31, 'water']], tints: ['#8d8a80', '#92805f', '#745b48'], ...bare, woods: [{ kinds: ['hedge', 'hedge', 'pine'], count: 22, between: [92, 150], height: [2, 5] }] },
    right: { land: [[6.5, 0], [9, -5, 'water'], [100, -6, 'water'], [140, 4, 'water'], [200, 23, 'water']], tints: ['#8d8a80', '#807a65', '#5c7376'], ...bare },
  },
  {
    name: 'Marin Headlands', from: 3470, mood: marineFog, posts: false, blend: 14,
    left: { land: [[12, 0], [21, -5, 'water'], [75, -6, 'water'], [100, 9, 'water'], [140, 43, 'water'], [200, 31, 'water']], tints: ['#a5895f', '#a0704f', '#7d5145'], grass: ['#b5a06d', '#9b7a50'], rocks: true },
    right: { land: [[12, 0], [27, 5], [45, 13], [75, 22], [140, 26], [200, 23]], tints: ['#b2925f', '#a0704f', '#7d5145'], grass: ['#b5a06d', '#9b7a50'], rocks: true, woods: [{ kinds: ['hedge'], count: 14, between: [12, 60], height: [0.8, 1.8] }] },
  },
  {
    name: 'The Siq', from: 3620, mood: lateAfternoon, posts: false, kerb: '#b06e54', blend: 24,
    left: { land: [[15, 0], [20, 8], [28, 28], [41, 42], [58, 34], [100, 58], [200, 44]], tints: ROSE, ...bare },
    right: { land: [[15, 0], [20, 8], [28, 24], [41, 34], [58, 34], [100, 48], [200, 59]], tints: ROSE_RIGHT, ...bare },
  },
  {
    name: 'Petra', from: 3975, mood: lateAfternoon, posts: false, kerb: '#c08361', blend: 22,
    left: { land: [[15, 0], [20, 8], [28, 28], [41, 42], [58, 31], [100, 58], [200, 44]], tints: ROSE, ...bare },
    right: { land: [[16, 0], [27, 1], [58, 1], [70, 36], [80, 51], [140, 29], [200, 59]], tints: ROSE_RIGHT, ...bare },
  },
];
