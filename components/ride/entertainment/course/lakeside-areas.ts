import type { Area, Woods } from './land';

const village: Woods[] = [{ kinds: ['birch', 'maple', 'poplar'], count: 12, between: [12, 38], height: [5, 10] }];
const pines: Woods[] = [{ kinds: ['pine', 'pine', 'birch'], count: 72, between: [26, 125], height: [7, 17] }];
const birches: Woods[] = [{ kinds: ['birch', 'birch', 'birch', 'maple'], count: 43, between: [10, 48], height: [6, 14] }];
const deepForest: Woods[] = [{ kinds: ['pine', 'pine', 'pine', 'maple'], count: 62, between: [11, 65], height: [8, 19] }];
const shrubs: Woods[] = [{ kinds: ['bush'], count: 18, between: [8, 25], height: [0.65, 1.45] }];
const islands: Woods[] = [{ kinds: ['pine', 'birch'], count: 40, between: [75, 152], height: [5, 12] }];
const scatteredPines: Woods[] = [{ kinds: ['pine', 'pine', 'birch'], count: 23, between: [16, 55], height: [5, 10] }];
const dwarfPines: Woods[] = [{ kinds: ['pine'], count: 13, between: [25, 92], height: [3, 6] }];
const fieldTrees: Woods[] = [{ kinds: ['poplar', 'birch'], count: 19, between: [36, 88], height: [5, 12] }];

const amber = ['#ffc258', '#cf6636', '#e59736'];
const meadow = ['#a9b65c', '#d9be55', '#878e3e'];
const heather = ['#cd623b', '#ef9144', '#994541'];
const dry = ['#d6ac6a', '#a38c59'];

export const lakesideAreas: Area[] = [
  {
    name: 'Bell quay and lantern harbour',
    from: 0,
    blend: 55,
    posts: false,
    kerb: '#a8968a',
    left: {
      land: [[6.5, -0.1], [16, -0.3], [21, 1, 'water'], [27, -3, 'water'], [100, -5, 'water'], [140, 5, 'water'], [200, 9, 'water']],
      tints: ['#ce9755', '#ae874c', '#697548'],
      woods: [...village, ...islands],
      grass: amber,
    },
    right: {
      land: [[9, 0.25], [21, 0.6], [35, 4], [58, 14], [100, 10], [140, 32], [200, 43]],
      tints: ['#c3a452', '#98904a', '#556344'],
      woods: [...village, ...pines],
      grass: meadow,
    },
  },
  {
    name: 'Birch hollow',
    from: 1200,
    blend: 65,
    left: {
      land: [[9, 0], [16, 0.2], [27, -1], [45, -2, 'water'], [58, -2, 'water'], [75, 3], [100, 13], [140, 29], [200, 16]],
      tints: ['#a2a450', '#79823e', '#416350'],
      woods: [...birches, ...islands, ...shrubs],
      grass: meadow,
      rocks: true,
    },
    right: {
      land: [[9, 0.45], [16, 1], [27, 4], [45, 12], [75, 7], [140, 25], [200, 39]],
      tints: ['#b49c48', '#898034', '#53653e'],
      woods: [...birches, ...pines, ...shrubs],
      grass: amber,
      rocks: true,
    },
  },
  {
    name: 'Twin sounds',
    from: 2150,
    blend: 48,
    posts: false,
    left: {
      land: [[5, -0.25], [6.5, -1], [12, -3, 'water'], [45, -4, 'water'], [75, 2, 'water'], [100, 10, 'water'], [140, -4, 'water'], [200, 3, 'water']],
      tints: ['#af866a', '#82736a', '#527160'],
      woods: [...islands],
      grass: dry,
    },
    right: {
      land: [[5, -0.2], [6.5, -0.9], [12, -3, 'water'], [75, -5, 'water'], [100, 3, 'water'], [140, 17, 'water'], [200, 26, 'water']],
      tints: ['#b98b65', '#8f7863', '#65744b'],
      woods: [...islands],
      grass: dry,
    },
  },
  {
    name: 'Ember camp',
    from: 2700,
    blend: 45,
    left: {
      land: [[9, 0], [21, 0.25], [35, 2], [45, 7], [75, 21], [100, 14], [200, 37]],
      tints: ['#bd8f48', '#8f7a42', '#5c5440'],
      woods: [...village, ...pines, ...shrubs],
      grass: amber,
      rocks: true,
    },
    right: {
      land: [[9, -0.1], [21, -0.45], [27, -1], [45, -2, 'water'], [75, -4, 'water'], [100, 2, 'water'], [140, 12, 'water'], [200, 4, 'water']],
      tints: ['#dcaa58', '#a68d45', '#5f794d'],
      woods: [...village, ...islands],
      grass: meadow,
      rocks: true,
    },
  },
  {
    name: 'Split granite',
    from: 3250,
    blend: 58,
    left: {
      land: [[9, 0], [12, 0.8], [16, 9], [21, 15], [35, 19], [58, 12], [100, 31], [200, 45]],
      tints: ['#a87751', '#85534c', '#584c51'],
      woods: [...scatteredPines, ...pines],
      grass: heather,
      rocks: true,
    },
    right: {
      land: [[6.5, 0.25], [12, 0], [16, -0.6], [21, 20], [27, 28], [45, 31], [75, 46], [140, 33], [200, 55]],
      tints: ['#ad8253', '#756162', '#514955'],
      woods: [...pines],
      grass: dry,
      rocks: true,
    },
  },
  {
    name: 'Mill village',
    from: 3820,
    blend: 45,
    left: {
      land: [[9, 0], [21, -0.25], [35, -1], [58, 2], [75, -2, 'water'], [100, -2, 'water'], [140, 12], [200, 24]],
      tints: ['#c7a350', '#919449', '#66724b'],
      woods: [...village, ...fieldTrees],
      grass: meadow,
    },
    right: {
      land: [[9, 0.2], [21, 0.6], [35, 6], [45, 6], [75, 24], [140, 40], [200, 33]],
      tints: ['#cea05a', '#ad8246', '#696043'],
      woods: [...village, ...pines],
      grass: amber,
    },
  },
  {
    name: 'Orchard bends',
    from: 4400,
    blend: 70,
    left: {
      land: [[6.5, -0.2], [16, -0.65], [21, -3], [35, -4], [45, -8], [58, -8], [75, -2, 'water'], [100, 3, 'water'], [140, 9], [200, 23]],
      tints: ['#d69d48', '#a28f45', '#586640'],
      woods: [...scatteredPines, ...islands],
      grass: amber,
    },
    right: {
      land: [[6.5, 0.25], [16, 0.7], [21, 4], [27, 4.5], [35, 12], [45, 13], [75, 32], [100, 26], [200, 52]],
      tints: ['#cf9a4b', '#a27a40', '#6a583d'],
      woods: [...scatteredPines, ...pines],
      grass: heather,
    },
  },
  {
    name: 'Bell ridge',
    from: 5250,
    blend: 85,
    left: {
      land: [[6.5, -0.1], [16, -0.5], [27, -6], [35, -6], [58, -19], [75, -21], [100, -10], [140, 12], [200, 19]],
      tints: ['#b5845a', '#8f5c55', '#655050'],
      woods: [...dwarfPines, ...islands],
      grass: heather,
      rocks: true,
    },
    right: {
      land: [[6.5, 0.3], [12, 0.7], [16, 1.4], [21, 8], [27, 10], [35, 19], [58, 27], [75, 22], [140, 48], [200, 62]],
      tints: ['#b28a5c', '#84645c', '#635968'],
      woods: [...dwarfPines],
      grass: dry,
      rocks: true,
    },
  },
  {
    name: 'White saddle',
    from: 6050,
    blend: 100,
    left: {
      land: [[6.5, 0], [16, -0.3], [21, -1], [27, -3], [45, -3], [58, 1], [75, 6], [100, 4], [140, 22], [200, 13]],
      tints: ['#b89b77', '#b1a59b', '#e1dde0'],
      woods: [...dwarfPines],
      grass: dry,
      rocks: true,
    },
    right: {
      land: [[9, 0.15], [21, 0.5], [35, 4], [45, 13], [75, 18], [100, 32], [140, 25], [200, 43]],
      tints: ['#d0ad7b', '#c6b6a9', '#eee1d8'],
      woods: [...dwarfPines],
      grass: dry,
      rocks: true,
    },
  },
  {
    name: 'Snow sheds',
    from: 6800,
    blend: 80,
    posts: false,
    left: {
      land: [[6.5, -0.15], [12, -0.4], [21, -4], [35, -8], [58, -7], [75, -18], [100, -13], [140, 6], [200, 25]],
      tints: ['#b99773', '#817661', '#4b6555'],
      woods: [...scatteredPines, ...islands],
      grass: dry,
      rocks: true,
    },
    right: {
      land: [[6.5, 0.1], [9, 0.5], [12, 10], [16, 17], [27, 24], [45, 19], [75, 37], [140, 46], [200, 60]],
      tints: ['#aa815e', '#796566', '#70606a'],
      woods: [...pines],
      grass: dry,
      rocks: true,
    },
  },
  {
    name: 'Timber valley',
    from: 7600,
    blend: 85,
    left: {
      land: [[9, 0.1], [21, 0.45], [35, 4], [58, 16], [75, 12], [140, 42], [200, 58]],
      tints: ['#ac8d49', '#736f3b', '#36564b'],
      woods: [...deepForest, ...pines, ...shrubs],
      grass: meadow,
      rocks: true,
    },
    right: {
      land: [[9, -0.15], [21, -0.6], [35, -3], [58, -6], [75, 1], [100, 13], [200, 24]],
      tints: ['#ba8349', '#7e783d', '#436452'],
      woods: [...deepForest, ...islands, ...shrubs],
      grass: amber,
      rocks: true,
    },
  },
  {
    name: 'Fjord farms',
    from: 8650,
    blend: 90,
    left: {
      land: [[9, 0.2], [21, 0.55], [35, 2], [58, 4], [75, 12], [100, 9], [140, 22], [200, 29]],
      tints: ['#e1ad4f', '#c59c42', '#879143'],
      woods: [...fieldTrees, ...islands],
      grass: amber,
    },
    right: {
      land: [[9, -0.2], [21, -0.65], [35, -3], [58, -3, 'water'], [100, -5, 'water'], [140, 6, 'water'], [200, 19, 'water']],
      tints: ['#bfaa59', '#96a04e', '#547254'],
      woods: [...village],
      grass: meadow,
    },
  },
  {
    name: 'Dragon cape',
    from: 9770,
    blend: 75,
    left: {
      land: [[6.5, -0.15], [9, -0.65], [16, -2, 'water'], [75, -5, 'water'], [140, -3, 'water'], [200, 7, 'water']],
      tints: ['#ca894e', '#856356', '#50645c'],
      grass: heather,
      rocks: true,
    },
    right: {
      land: [[9, 0.35], [16, 1.1], [21, 6], [27, 7], [45, 20], [58, 16], [100, 32], [140, 25], [200, 53]],
      tints: ['#c58449', '#9a6240', '#67523e'],
      woods: [...scatteredPines, ...pines],
      grass: heather,
      rocks: true,
    },
  },
  {
    name: 'Heather headland',
    from: 10350,
    blend: 90,
    left: {
      land: [[6.5, -0.15], [9, -0.65], [16, -2, 'water'], [75, -5, 'water'], [140, -3, 'water'], [200, 7, 'water']],
      tints: ['#b99a63', '#80685a', '#50645c'],
      grass: dry,
      rocks: true,
    },
    right: {
      land: [[9, 0.35], [16, 1.1], [21, 4], [27, 7], [45, 16], [58, 16], [100, 32], [140, 25], [200, 53]],
      tints: ['#b0924f', '#83704a', '#5d5a45'],
      woods: [...scatteredPines, ...pines],
      grass: heather,
      rocks: true,
    },
  },
  {
    name: 'Home shore',
    from: 10950,
    blend: 65,
    posts: false,
    left: {
      land: [[6.5, -0.1], [16, -0.3], [21, -1], [35, -3, 'water'], [75, -4, 'water'], [100, 4, 'water'], [140, 10, 'water'], [200, -4, 'water']],
      tints: ['#cf9754', '#ac8449', '#697548'],
      woods: [...village, ...islands],
      grass: amber,
      rocks: true,
    },
    right: {
      land: [[9, 0.25], [21, 0.6], [35, 4], [58, 14], [100, 10], [140, 32], [200, 43]],
      tints: ['#c3a452', '#98904a', '#556344'],
      woods: [...village, ...pines],
      grass: meadow,
      rocks: true,
    },
  },
];
