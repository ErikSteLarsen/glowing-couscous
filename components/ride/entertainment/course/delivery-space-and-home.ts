import type { CourseMap } from './land';
import { pip } from './delivery-pip';

export const spaceAndHome: CourseMap = {
  areas: [{
    name: 'Placeholder',
    from: 5400,
    left: { land: [[6.5, 0], [35, 2], [75, 14]], tints: ['#a6a1b8', '#a6a1b8', '#a6a1b8'], grass: [] },
    right: { land: [[6.5, 0], [35, 2], [75, 14]], tints: ['#a6a1b8', '#a6a1b8', '#a6a1b8'], grass: [] },
  }],
  sights: [{ name: 'Pip', at: 5460, build: (k) => pip(k, k.ground(0, 16)) }],
};
