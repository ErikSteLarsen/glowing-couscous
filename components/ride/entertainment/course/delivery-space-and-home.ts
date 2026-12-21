import { airMail } from './delivery-airmail';
import { borrowedTime } from './delivery-clockwork';
import { electricHarbour } from './delivery-harbour';
import { moonDairy } from './delivery-moon';
import type { CourseMap } from './land';
import type { Mood } from './mood';

export const moonMood: Mood = {
  sky: [[0, '#090e26'], [0.43, '#151d42'], [0.76, '#353769'], [1, '#806898']],
  sun: { disc: '#fff5d4', glow: ['#fff5d4', '#a99bc855', '#80689800'], size: 20, height: 420 },
  stars: true, clouds: 'none', horizon: 'hills', ridges: ['#6b6796', '#57558a', '#47487a'],
  haze: ['#635e8b', '#434366'], water: ['#364275', '#5964a2', '#b5e2ff'], glitter: '#a1e0ff', fog: '#59587f', density: 0.0054,
  light: { sun: '#dde8ff', strength: 2.45, above: '#b8c8ff', below: '#797497', fill: 1.75 },
};
export const harbourMood: Mood = {
  sky: [[0, '#100f31'], [0.43, '#2f2263'], [0.76, '#963975'], [1, '#ff8069']],
  sun: { disc: '#ffe6ad', glow: ['#ffe6ad', '#e86f8066', '#96397500'], size: 62 },
  stars: true, clouds: 'streaks', horizon: 'city', ridges: ['#7a3b7c', '#4c2c68', '#2c2150'],
  haze: ['#ba5785', '#44306a'], water: ['#142659', '#4c378c', '#21e9dc'], glitter: '#ff64a5', fog: '#68407e', density: 0.0068,
  light: { sun: '#ffabc8', strength: 1.95, above: '#bccaff', below: '#885181', fill: 2.05 },
};
export const clockworkMood: Mood = {
  sky: [[0, '#37436c'], [0.43, '#9e7790'], [0.76, '#f69d65'], [1, '#ffe6a0']],
  sun: { disc: '#fff9c9', glow: ['#ffeeb0', '#ffbd6f88', '#f69d6500'], size: 58, height: 150 },
  clouds: 'streaks', horizon: 'hills', ridges: ['#d99470', '#b87862', '#8b5c5a', '#6d4a55'],
  haze: ['#dda373', '#805b69'], water: ['#385960', '#8d8770', '#fce099'], glitter: '#ffc04d', fog: '#bb876f', density: 0.0068,
  light: { sun: '#ffd094', strength: 2.5, above: '#ffe6ca', below: '#b97864', fill: 1.8 },
};
export const airMailMood: Mood = {
  sky: [[0, '#6175bb'], [0.43, '#eca7ab'], [0.76, '#ffd698'], [1, '#fff1cb']],
  sun: { disc: '#fffbd9', glow: ['#fff3c4', '#ffe0a077', '#ffd69800'] },
  clouds: 'puffs', horizon: 'hills', ridges: ['#edc0a5', '#dda58d', '#c98b78', '#b5746a'],
  haze: ['#f7d5b5', '#c99985'], water: ['#459bb0', '#8dd4d2', '#fff1ce'], glitter: '#ffe299', fog: '#eac3aa', density: 0.0063,
  light: { sun: '#ffdeaf', strength: 2.5, above: '#fff4e6', below: '#d88f79', fill: 1.8 },
};

const leftHome: CourseMap['areas'][number]['left'] = {
  land: [[6.5, 0], [21, 0.3], [35, 2], [58, 9], [75, 4], [100, 16], [140, 9], [200, 26]], tints: ['#eab875', '#d78d60', '#9a6353'], grass: [],
};
const rightHome: CourseMap['areas'][number]['right'] = {
  land: [[6.5, 0], [27, 0], [45, -2], [58, 2], [75, 8], [100, 19], [140, 6], [200, 15]], tints: ['#eec98e', '#db9563', '#ac7160'], grass: [],
};
const blossom = [{ kinds: ['blossom'], count: 5, between: [40, 75], height: [5, 9] }] as const;

/** The moon, a city at night, clockwork and the post office, and back to the desk where the letter is opened. */
export const spaceAndHome: CourseMap = {
  areas: [
    {
      name: 'Moon dairy', from: 5400, mood: moonMood, posts: false,
      left: { land: [[6.5, 0], [21, 0.2], [35, 4], [45, -1], [58, 4], [75, 1], [100, 14], [140, 2], [200, 17]], tints: ['#b1b1ce', '#8b88aa', '#615e83'], grass: [] },
      right: { land: [[6.5, 0], [21, 0.1], [35, -1], [58, 2], [75, 10], [100, 4], [140, 17], [200, 10]], tints: ['#c8bdd1', '#978ba7', '#706587'], grass: [] },
    },
    {
      name: 'Electric harbour', from: 6300, mood: harbourMood, posts: false,
      left: { land: [[6.5, 0], [21, 0], [35, 1], [58, 4], [75, 2], [100, 15], [140, 4], [200, 24]], tints: ['#575074', '#343451', '#242343'], grass: [] },
      right: { land: [[6.5, 0], [16, 0], [21, -4, 'water'], [58, -6, 'water'], [75, 1, 'water'], [100, 3], [140, 6], [200, 19]], tints: ['#605576', '#3c395d', '#282c50'], grass: [] },
    },
    {
      name: 'Borrowed time', from: 7200, mood: clockworkMood, posts: false,
      left: { land: [[6.5, 0], [21, 0.5], [35, 6], [58, 6], [75, 16], [100, 8], [140, 30], [200, 12]], tints: ['#c89966', '#9f674c', '#59435a'], grass: ['#c58849', '#f6c46a'], woods: [{ kinds: ['poplar'], count: 6, between: [60, 98], height: [10, 18] }] },
      right: { land: [[6.5, 0.1], [21, 0], [35, 3], [45, 12], [58, 12], [75, 5], [100, 22], [140, 8], [200, 34]], tints: ['#d6ae73', '#a77653', '#6d4845'], grass: ['#c58849', '#f6c46a'], woods: [{ kinds: ['poplar'], count: 6, between: [60, 98], height: [10, 18] }] },
    },
    { name: 'Air mail', from: 8100, mood: airMailMood, posts: false, left: { ...leftHome, woods: blossom }, right: { ...rightHome, woods: blossom } },
    { name: 'Nearly home', from: 8800, mood: airMailMood, posts: false, left: leftHome, right: rightHome },
  ],
  sights: [...moonDairy, ...electricHarbour, ...borrowedTime, ...airMail],
};
