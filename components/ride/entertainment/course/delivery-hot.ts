import type { CourseMap } from './land';
import { pip } from './delivery-pip';

export const hotWorlds: CourseMap = {
  areas: [{
    name: 'Placeholder',
    from: 2700,
    left: { land: [[6.5, 0], [35, 2], [75, 14]], tints: ['#47776b', '#47776b', '#47776b'], grass: [] },
    right: { land: [[6.5, 0], [35, 2], [75, 14]], tints: ['#47776b', '#47776b', '#47776b'], grass: [] },
  }],
  sights: [{ name: 'Pip', at: 2760, build: (k) => pip(k, k.ground(0, 16)) }],
};
