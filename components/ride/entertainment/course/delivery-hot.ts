import { kiln } from './delivery-kiln';
import { orchestra } from './delivery-orchestra';
import { moonRocks, updraft } from './delivery-updraft';
import type { CourseMap } from './land';
import type { Mood } from './mood';

export const orchestraMood: Mood = {
  sky: [[0, '#171037'], [0.43, '#382561'], [0.76, '#794882'], [1, '#ce7ba2']],
  sun: { disc: '#ffebc1', glow: ['#ffebc1', '#79488273', '#79488200'] },
  stars: true,
  clouds: 'none',
  horizon: 'hills',
  ridges: ['#8d5c97', '#6a4a8c', '#4d3a79', '#392d62'],
  haze: ['#995790', '#413467'],
  water: ['#242457', '#76539f', '#76f6ca'],
  glitter: '#fec679',
  fog: '#594377',
  density: 0.008,
  light: { sun: '#c4bbff', strength: 1.65, above: '#e7d7ff', below: '#79598b', fill: 1.9 },
};

export const kilnMood: Mood = {
  sky: [[0, '#372741'], [0.43, '#933d42'], [0.76, '#ff773d'], [1, '#ffc567']],
  sun: { disc: '#fff4a0', glow: ['#fff4a0', '#ff773d73', '#ff773d00'] },
  clouds: 'streaks',
  horizon: 'peaks',
  haze: ['#e98253', '#783b4a'],
  water: ['#ff501c', '#c93628', '#ffc23a'],
  glitter: '#ffe879',
  fog: '#be6351',
  density: 0.0073,
  light: { sun: '#ffbb72', strength: 2.55, above: '#ffd9bc', below: '#ff7042', fill: 1.75 },
};

export const updraftMood: Mood = {
  sky: [[0, '#236fcb'], [0.43, '#63bffa'], [0.76, '#ffbfbd'], [1, '#fff1c8']],
  sun: { disc: '#ffffd9', glow: ['#ffffd9', '#ffbfbd73', '#ffbfbd00'] },
  clouds: 'puffs',
  horizon: 'none',
  haze: ['#ffe3cd', '#91bde7'],
  water: ['#6ea4eb', '#a2ddf9', '#fff5e8'],
  glitter: '#fffff1',
  fog: '#c1dbf0',
  density: 0.0055,
  light: { sun: '#ffe1b6', strength: 2.65, above: '#fffaff', below: '#a6bced', fill: 1.85 },
};

/** Worlds four to six: an orchestra of mushrooms at midnight, a pottery kiln, and the windy sky above it. */
export const hotWorlds: CourseMap = {
  areas: [
    {
      name: 'Midnight orchestra',
      from: 2700,
      mood: orchestraMood,
      posts: false,
      left: {
        land: [[6.5, 0], [16, 0.1], [27, 3], [45, 10], [58, 7], [75, 24], [140, 13], [200, 31]],
        tints: ['#47776b', '#355367', '#302b58'],
        grass: ['#6baa93', '#9376b8'],
        woods: [{ kinds: ['pine'], count: 8, between: [48, 96], height: [13, 24] }],
      },
      right: {
        land: [[6.5, 0], [21, -0.6], [35, -2], [58, 4], [75, 18], [100, 8], [140, 27], [200, 16]],
        tints: ['#547d71', '#475374', '#3d3062'],
        grass: ['#6baa93', '#9376b8'],
        woods: [{ kinds: ['pine'], count: 8, between: [48, 96], height: [13, 24] }],
      },
    },
    {
      name: 'The kiln',
      from: 3600,
      mood: kilnMood,
      posts: false,
      left: {
        land: [[6.5, 0], [16, -0.3], [27, -4, 'water'], [58, -5, 'water'], [75, 4, 'water'], [100, 7], [140, 29], [200, 10]],
        tints: ['#85505a', '#513947', '#38283d'],
        grass: [],
      },
      right: {
        land: [[6.5, 0.2], [21, 1], [35, 10], [45, 10], [58, 21], [75, 15], [100, 40], [140, 22], [200, 51]],
        tints: ['#a56453', '#714048', '#492f41'],
        grass: [],
      },
    },
    {
      name: 'Updraft',
      from: 4500,
      mood: updraftMood,
      posts: false,
      left: {
        land: [[6.5, 0], [12, -0.4], [21, -6], [45, -4, 'water'], [75, -5, 'water'], [100, 2, 'water'], [140, 4], [200, -2, 'water']],
        tints: ['#a6dc8f', '#799bc7', '#95b4dc'],
        grass: ['#82be68', '#ffe294'],
      },
      right: {
        land: [[6.5, 0.1], [16, 0.3], [27, -5], [45, -3, 'water'], [100, -6, 'water'], [140, 7, 'water'], [200, -4, 'water']],
        tints: ['#c4e88e', '#839fd1', '#b2c5e6'],
        grass: ['#82be68', '#ffe294'],
      },
    },
  ],
  sights: [...orchestra, ...kiln, ...updraft, ...moonRocks],
};
