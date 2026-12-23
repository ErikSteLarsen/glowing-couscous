import type { Area, CourseMap, LandPoint, Side, Woods } from './land';
import { firstHalf } from './riverside-sights-1';
import { secondHalf } from './riverside-sights-2';
import { verges } from './riverside-verges';

const PLAIN = ['#76a948', '#9cbe51', '#d2d962', '#fff3cd'];
const FLOWERS = ['#79ac47', '#a3c957', '#ffd54c', '#fff5db', '#ee7080'];
const REEDS = ['#549965', '#81b856', '#b8ce71', '#fffff0'];

const trees = (kinds: Woods['kinds'], count: number, between: readonly [number, number], height: readonly [number, number]): Woods => ({ kinds, count, between, height });
const side = (land: readonly LandPoint[], tints: Side['tints'], grass: readonly string[], ...woods: Woods[]): Side => ({ land, tints, grass, woods });

const quay = side([[5, 0], [9, -0.4], [12, -0.9], [16, -1.5, 'water'], [35, -5, 'water'], [58, -3, 'water'], [75, 2, 'water'], [100, 6], [140, 16], [200, 12]],
  ['#99bc61', '#8fb375', '#68995d'], REEDS, trees(['willow', 'oak'], 32, [75, 160], [6, 16]));
const town = side([[5, 0], [12, 0], [27, 0.25], [45, 1], [75, 6], [100, 14], [140, 9], [200, 22]],
  ['#a4c759', '#a7c766', '#709f59'], FLOWERS, trees(['blossom', 'poplar'], 14, [12, 48], [5, 11]), trees(['oak'], 25, [48, 150], [8, 17]));
const parkland = side([[5, -0.2], [12, 0], [21, 1], [45, 2], [75, 9], [100, 6], [140, 22], [200, 17]],
  ['#8ebd53', '#82b74e', '#619456'], PLAIN, trees(['hedge'], 10, [10, 22], [1, 2]), trees(['oak'], 25, [36, 140], [7, 17]));
const reedBank = side([[5, -0.25], [9, -0.8], [12, 0.6, 'water'], [16, -2, 'water'], [35, -4, 'water'], [58, -2, 'water'], [75, 3, 'water'], [100, 4], [140, 17], [200, 9]],
  ['#87ba5b', '#67a567', '#568c54'], REEDS, trees(['willow'], 6, [9, 11], [4, 7]), trees(['willow', 'poplar'], 38, [75, 160], [6, 17]));
const petals = side([[5, 0], [9, 0.2], [21, 0.65], [45, 2], [58, 5], [75, 4], [100, 9], [140, 20], [200, 12]],
  ['#adcb59', '#a3bf48', '#7cad54'], FLOWERS, trees(['poplar'], 18, [48, 90], [9, 16]), trees(['oak'], 24, [91, 180], [7, 14]));
/** Deep water right beside the road, for the bridges. */
const gorge = side([[5, -0.4], [6.5, -1.5], [9, -8, 'water'], [21, -10, 'water'], [45, -10, 'water'], [75, -4, 'water'], [100, 3, 'water'], [140, 8], [200, 17]],
  ['#91bb55', '#83b766', '#57945a'], REEDS, trees(['willow', 'oak'], 40, [100, 170], [6, 16]));
/** The same wide river with a meadow bank that leads the eye down to it. */
const riverMeadow = side([[5, -0.2], [9, -0.9], [16, -3.2], [21, 0.4, 'water'], [27, -3, 'water'], [45, -8, 'water'], [75, -4, 'water'], [100, 3, 'water'], [140, 8], [200, 17]],
  ['#91bb55', '#83b766', '#57945a'], REEDS, trees(['willow'], 4, [10, 15], [4, 7]), trees(['willow', 'oak'], 40, [96, 170], [6, 16]));
const wheat = side([[5, -0.1], [12, 0], [27, 0.3], [45, 0.6], [75, 3], [100, 8], [140, 5], [200, 20]],
  ['#afc955', '#e5c757', '#a4b651'], ['#9cbe51', '#e8c65a', '#d2b04a', '#f2dc8a'], trees(['poplar'], 16, [53, 90], [8, 17]), trees(['oak'], 16, [100, 180], [9, 16]));
const embankment = side([[5, -0.2], [9, -0.4], [12, 0.3], [21, 0.4], [27, 0.8], [35, 3], [45, 8], [58, 12], [75, 10], [140, 19], [200, 13]],
  ['#94c459', '#89b456', '#609557'], PLAIN, trees(['hedge'], 10, [26, 35], [1, 2]), trees(['oak', 'poplar'], 42, [40, 140], [7, 17]));
const dairy = side([[5, 0], [12, 0.1], [27, 1], [45, 4], [58, 3], [75, 1], [100, 8], [140, 15], [200, 24]],
  ['#91c451', '#78b548', '#639753'], FLOWERS, trees(['oak', 'blossom'], 12, [16, 45], [5, 10]), trees(['oak'], 28, [48, 150], [9, 16]));
const vineyard = side([[5, 0.1], [9, 0.3], [12, 1], [21, 2], [27, 5], [35, 5], [45, 9], [58, 9], [75, 16], [100, 17], [140, 30], [200, 17]],
  ['#9ac453', '#98ad46', '#749747'], PLAIN, trees(['poplar'], 14, [65, 90], [10, 17]), trees(['oak'], 20, [95, 155], [6, 13]));
const canal = side([[5, -0.2], [9, -0.9], [12, -2], [16, -4], [21, 0.4, 'water'], [27, -3, 'water'], [45, -4, 'water'], [58, 1, 'water'], [75, 1], [100, 8], [140, 6], [200, 20]],
  ['#92bb54', '#78a757', '#5a955d'], REEDS, trees(['willow'], 17, [58, 78], [6, 11]), trees(['oak'], 27, [80, 165], [9, 18]));
const fen = side([[5, -0.2], [9, -0.9], [12, -2], [27, 0.4, 'water'], [35, -2.5, 'water'], [45, -1.5, 'water'], [58, 1.6, 'water'], [75, -3, 'water'], [100, 2, 'water'], [140, 7], [200, 19]],
  ['#81b961', '#71ac6a', '#58985e'], REEDS, trees(['willow'], 14, [50, 66], [4, 9]), trees(['willow', 'oak'], 35, [110, 180], [7, 16]));
const orchards = side([[5, 0.1], [12, 0.2], [21, 1], [35, 1], [58, 5], [75, 11], [100, 8], [140, 21], [200, 15]],
  ['#a6cb5d', '#8bbc53', '#6da454'], FLOWERS, trees(['blossom', 'oak'], 28, [15, 65], [4, 8]), trees(['poplar'], 21, [70, 125], [9, 15]));

/** Where the road runs high above the river, the bank slopes evenly so it stays green instead of turning to bare rock. */
const highMeadow = side([[5, -0.2], [9, -0.9], [12, -2], [27, 0.4, 'water'], [35, -4, 'water'], [45, -8, 'water'], [75, -4, 'water'], [100, 3, 'water'], [140, 8], [200, 17]],
  ['#9fc058', '#8db85f', '#57945a'], REEDS, trees(['willow'], 4, [10, 15], [4, 7]), trees(['willow', 'oak'], 40, [96, 170], [6, 16]));
const highCanal = side([[5, -0.2], [9, -1], [12, -2.6], [27, 0.5, 'water'], [35, -3, 'water'], [45, -4, 'water'], [58, -1, 'water'], [75, -6], [100, 8], [140, 6], [200, 20]],
  ['#92bb54', '#78a757', '#5a955d'], REEDS, trees(['willow'], 17, [64, 84], [6, 11]), trees(['oak'], 27, [84, 165], [9, 18]));
const regattaBank = side([[5, -0.25], [9, -1.2], [21, 0.3, 'water'], [27, -2.5, 'water'], [35, -4, 'water'], [58, -2, 'water'], [75, 3, 'water'], [100, 4], [140, 17], [200, 9]],
  ['#87ba5b', '#67a567', '#568c54'], REEDS, trees(['willow', 'poplar'], 38, [75, 160], [6, 17]));
const gardenQuay: Side = { ...quay, land: [[5, 0], [9, -0.6], [12, -1.4], [16, -0.4, 'water'], [21, -3, 'water'], [35, -5, 'water'], [58, -3, 'water'], [75, 2, 'water'], [100, 6], [140, 16], [200, 12]] };

// The same land under another crop, so neighbouring stretches differ.
const buttercups: Side = { ...dairy, tints: ['#b4cc50', '#d9cf52', '#86ad4f'] };
const clover: Side = { ...dairy, tints: ['#a3c766', '#a9c56a', '#6d9d5c'] };
const barley: Side = { ...parkland, tints: ['#b9c25c', '#dcc873', '#9dab5d'], grass: ['#d2b04a', '#e8c65a', '#9cbe51', '#f2dc8a'] };
const marsh: Side = { ...dairy, tints: ['#8abf74', '#78ae82', '#558f78'], grass: REEDS };
const fairground: Side = { ...town, tints: ['#b2c564', '#c4c677', '#7ea25c'] };
const poppyDowns: Side = { ...petals, tints: ['#b9c65b', '#d3c065', '#93a65a'], grass: ['#d2b04a', '#9cbe51', '#e8432f', '#f2dc8a'] };
const lawn: Side = { ...parkland, tints: ['#a2ce60', '#93c768', '#64995b'] };

const areas: Area[] = [
  { name: 'Market Quay', from: 0, left: quay, right: town, blend: 45, posts: false, kerb: '#b9ad98' },
  { name: 'Poplar Walk', from: 550, left: reedBank, right: parkland, blend: 55 },
  { name: 'Bulb Polders', from: 1150, left: riverMeadow, right: petals, blend: 60 },
  { name: 'Kingfisher Bridge', from: 1838, left: gorge, right: gorge, blend: 14, posts: false, kerb: '#8f9c9c', bridge: '#b9b2a2', landings: [1843, 1957] },
  { name: 'Gold Span', from: 1962, left: wheat, right: highMeadow, blend: 14, posts: false },
  { name: 'Valley Express', from: 2600, left: embankment, right: dairy, blend: 60 },
  { name: 'Buttercup Common', from: 3550, left: buttercups, right: canal, blend: 60 },
  { name: 'Clover Common', from: 3930, left: clover, right: canal, blend: 40 },
  { name: 'High Cellars', from: 4350, left: vineyard, right: dairy, blend: 60 },
  { name: 'Mill Reach', from: 5100, left: parkland, right: highCanal, blend: 60 },
  { name: 'Barley Reach', from: 5460, left: barley, right: highCanal, blend: 30 },
  { name: 'Heron Fen', from: 5800, left: marsh, right: fen, blend: 60, posts: false },
  { name: 'Summer Fair', from: 6420, left: fairground, right: lawn, blend: 50, posts: false },
  { name: 'Sunflower Bend', from: 7190, left: petals, right: highMeadow, blend: 60 },
  { name: 'Poppy Downs', from: 7440, left: poppyDowns, right: highMeadow, blend: 40 },
  { name: 'Apple Bridge', from: 8020, left: gorge, right: gorge, blend: 12, posts: false, kerb: '#8a6f5a', bridge: '#a99f8e', landings: [8022, 8098] },
  { name: 'Apple Bank', from: 8100, left: highMeadow, right: orchards, blend: 12, posts: false },
  { name: 'Regatta', from: 8650, left: regattaBank, right: lawn, blend: 60 },
  { name: 'Kitchen Gardens', from: 9350, left: gardenQuay, right: town, blend: 50, posts: false },
];

export const riverside: CourseMap = { areas, sights: [...firstHalf, ...secondHalf, ...verges] };
