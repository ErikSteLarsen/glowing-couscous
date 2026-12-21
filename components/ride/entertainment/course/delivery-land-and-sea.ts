import type { CourseMap } from './land';
import { pip } from './delivery-pip';

export const landAndSea: CourseMap = {
  areas: [{
    name: 'Placeholder',
    from: 0,
    left: { land: [[6.5, 0], [35, 2], [75, 14]], tints: ['#e4b675', '#e4b675', '#e4b675'], grass: [] },
    right: { land: [[6.5, 0], [35, 2], [75, 14]], tints: ['#e4b675', '#e4b675', '#e4b675'], grass: [] },
  }],
  sights: [{ name: 'Pip', at: 60, build: (k) => pip(k, k.ground(0, 16)) }],
};
