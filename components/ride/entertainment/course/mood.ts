import type { VirtualCourse } from '@/lib/ride/virtual-course';

/** The light, weather and horizon of a course. */
export type Mood = {
  /** Sky colours from the top (0) to the horizon (1). */
  sky: ReadonlyArray<readonly [number, string]>;
  sun: { disc: string; glow: readonly [string, string, string] };
  clouds: 'streaks' | 'puffs';
  horizon: 'peaks' | 'hills';
  /** Far water at the horizon, and nearer below it. They also tint the lake into the distance. */
  haze: readonly [string, string];
  /** Water close by and further out, and the foam along the shore. */
  water: readonly [string, string, string];
  /** Colour of the sun's path on the water. */
  glitter: string;
  fog: string;
  light: { sun: string; strength: number; above: string; below: string; fill: number };
};

const sunset: Mood = {
  sky: [[0, '#275176'], [0.43, '#6899ad'], [0.75, '#f6b59e'], [1, '#ffe5ae']],
  sun: { disc: '#fffbdc', glow: ['#ffefa7', '#ffb67b88', '#ffa18300'] },
  clouds: 'streaks',
  horizon: 'peaks',
  haze: ['#e4aaa0', '#4a7a8f'],
  water: ['#14404f', '#428291', '#52a199'],
  glitter: '#ff8f38',
  fog: '#b09b9e',
  light: { sun: '#ffdcad', strength: 2.35, above: '#fff6ed', below: '#bfa2ab', fill: 1.65 },
};

const morning: Mood = {
  sky: [[0, '#2b7cc0'], [0.43, '#69b1df'], [0.78, '#b9e0ee'], [1, '#f6f3dc']],
  sun: { disc: '#fffef0', glow: ['#fffbe0', '#fff3c077', '#fff3c000'] },
  clouds: 'puffs',
  horizon: 'hills',
  haze: ['#d3e8e6', '#4f97b5'],
  water: ['#1b5f78', '#4fa3b8', '#8fd0c4'],
  glitter: '#fff0b8',
  fog: '#b9d2d4',
  light: { sun: '#fff0cf', strength: 2.7, above: '#eef8ff', below: '#a9b58e', fill: 1.75 },
};

export function courseMood(course: VirtualCourse): Mood {
  return course.name === 'Riverside Flats' ? morning : sunset;
}
