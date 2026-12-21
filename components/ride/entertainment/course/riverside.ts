import type { Area, CourseMap, Side, Sight } from './land';
import { bunting, house, person } from './props';

const shore: Side = {
  land: [[5, -0.3], [9, -1], [16, -1.6], [27, 1.2, 'water'], [45, -2, 'water'], [100, -5, 'water']],
  tints: ['#c68647', '#b5803f', '#96714b'],
  woods: [{ kinds: ['pine', 'birch'], count: 8, between: [10, 25], height: [4, 9] }],
  rocks: true,
};
const hillside: Side = {
  land: [[5, 0.4], [9, 1.6], [16, 4], [35, 11], [75, 24], [140, 40]],
  tints: ['#c68647', '#a8743f', '#6f6a45'],
  woods: [{ kinds: ['pine', 'pine', 'birch'], count: 70, between: [11, 90], height: [5, 14] }],
  rocks: true,
};

const areas: Area[] = [
  { name: 'Start village', from: 0, left: shore, right: hillside },
  { name: 'Forest', from: 1000, left: { ...hillside, land: [[9, 0.3], [21, 3], [58, 9], [140, 20]] }, right: hillside },
];

const sights: Sight[] = [
  {
    name: 'Start gate',
    at: 6,
    clear: [[-30, 40, -30, 30]],
    build(k) {
      const f = k.road(0);
      for (const x of [-4.6, 4.6]) k.box(f, x, -0.5, 0, 0.5, 7.6, 0.5, '#fff3ce');
      k.box(f, 0, 6.4, 0, 9.7, 1.1, 0.4, '#cf4833');
      k.sign(f, 0, 6.95, 0.25, 4, 0.8, 'Lap');
      house(k, k.ground(-14, 17), { wall: '#cf4833' });
      const g = k.ground(-12, -7);
      for (let i = 0; i < 4; i++) person(k, g, 0, i * 0.9, { top: ['#f49a37', '#3a7ca5', '#fff3ce', '#b5452a'][i], cheer: i % 2 === 0 });
      bunting(k, f, [-4.6, 6, 0], [-4.6, 4, 14]);
      k.moving(k.ground(20, 40, 0, 30), (s, o) => s.ball(o, 0, 0, 0, 5, '#ff8050', 6, 12, 8), (o, t) => { o.position.y = Math.sin(t * 0.3) * 2; });
    },
  },
];

export const riverside: CourseMap = { areas, sights };
