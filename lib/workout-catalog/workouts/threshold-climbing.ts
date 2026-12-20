import type { CatalogWorkout } from '../types.ts';
import { warmup, work, easy, cooldown } from './threshold-steps.ts';

export const climbingWorkouts: CatalogWorkout[] = [
  {
    slug: 'chalk-gearing',
    name: 'Chalk Gearing',
    category: 'climbing',
    level: 'beginner',
    summary: 'Four brief seated efforts introduce the feel of climbing at a lower cadence.',
    tags: ['indoor', 'base', 'climbing', 'low-cadence'],
    items: [
      warmup(10),
      { repeat: 4, steps: [work(3.5, 88, [70, 78], 'Stay seated and press evenly through each turn.'), easy(2.5)] },
      cooldown(6),
    ],
  },
  {
    slug: 'quarry-posture',
    name: 'Quarry Posture',
    category: 'climbing',
    level: 'beginner',
    summary: 'Short standing spells break up three seated climbing efforts at the same power.',
    tags: ['indoor', 'base', 'climbing', 'standing'],
    items: [
      warmup(11),
      {
        repeat: 3,
        steps: [
          work(4, 88, [80, 90], 'Stay seated and keep hand pressure light.'),
          work(0.5, 88, [72, 82], 'Rise smoothly and keep power steady.'),
          work(3.5, 88, [80, 90], 'Sit gently and reestablish your rhythm.'),
          easy(1.5),
        ],
      },
      cooldown(5.5),
    ],
  },
  {
    slug: 'granite-footing',
    name: 'Granite Footing',
    category: 'climbing',
    level: 'intermediate',
    summary: 'Three seated climbs alternate lower cadence and normal cadence at 92% FTP.',
    tags: ['indoor', 'build', 'climbing', 'low-cadence'],
    items: [
      warmup(11),
      {
        repeat: 3,
        steps: [
          work(5, 92, [65, 73], 'Stay seated and press evenly with quiet hips.'),
          work(5, 92, [83, 93], 'Bring cadence up gradually at the same power.'),
          easy(2.5),
        ],
      },
      cooldown(6.5),
    ],
  },
  {
    slug: 'three-stone-terrace',
    name: 'Three Stone Terrace',
    category: 'climbing',
    level: 'intermediate',
    summary: 'Three climbs grow longer and firmer, ending with a sustained block at 96% FTP.',
    tags: ['indoor', 'build', 'climbing', 'progression'],
    items: [
      warmup(12, 82),
      work(8, 88, [72, 82], 'Start the first climb seated and smooth.'),
      easy(4),
      work(10, 92, [75, 85], 'Build pressure gradually and keep your hips quiet.'),
      easy(4),
      work(12, 96, [80, 90], 'Choose a sustainable cadence and hold it.'),
      work(4, 65, [83, 93], 'Let the legs loosen on the easy spin.'),
      cooldown(6),
    ],
  },
  {
    slug: 'mortar-and-moss',
    name: 'Mortar and Moss',
    category: 'climbing',
    level: 'intermediate',
    summary: 'Two long climbing blocks alternate seated work with short standing changes.',
    tags: ['indoor', 'long', 'build', 'climbing', 'standing'],
    items: [
      warmup(12),
      {
        repeat: 3,
        steps: [
          work(6, 89, [78, 88], 'Stay seated with light hands.'),
          work(0.5, 95, [70, 80], 'Rise smoothly and lift the power slightly.'),
        ],
      },
      easy(6),
      {
        repeat: 3,
        steps: [
          work(7, 91, [78, 88], 'Sit tall and keep the effort even.'),
          work(0.5, 97, [70, 80], 'Stand briefly and keep the bike stable.'),
        ],
      },
      work(7, 65, [84, 94], 'Spin easily back at your normal cadence.'),
      cooldown(8),
    ],
  },
  {
    slug: 'folded-escarpment',
    name: 'Folded Escarpment',
    category: 'climbing',
    level: 'advanced',
    summary: 'Three long climbs step from seated torque work to higher-cadence threshold finishes.',
    tags: ['indoor', 'long', 'build', 'climbing', 'low-cadence'],
    items: [
      warmup(14, 82),
      {
        repeat: 3,
        steps: [
          work(9, 90, [68, 76], 'Stay seated and apply pressure evenly.'),
          work(5, 98, [83, 93], 'Raise cadence first and then settle into threshold.'),
          easy(4),
        ],
      },
      work(14, 67, [83, 93], 'Hold an easy endurance rhythm after the climbs.'),
      cooldown(8),
    ],
  },
  {
    slug: 'last-light-on-shale',
    name: 'Last Light on Shale',
    category: 'climbing',
    level: 'advanced',
    summary: 'Three seated climbs are spaced across two and a half hours of indoor endurance.',
    tags: ['indoor', 'long', 'race-prep', 'climbing', 'low-cadence', 'durability'],
    items: [
      warmup(14),
      work(24, 65, [83, 93], 'Settle in at conversational effort and fuel early.'),
      {
        repeat: 2,
        steps: [
          work(8, 89, [69, 77], 'Stay seated and keep even pressure through each turn.'),
          work(5, 92, [82, 92], 'Spin a little faster as the power rises.'),
          easy(3),
          work(28, 67, [83, 93], 'Use the endurance stretch to drink and refuel.'),
        ],
      },
      work(7, 88, [72, 80], 'Keep the last climb seated and controlled.'),
      work(8, 91, [83, 93], 'Lift cadence and finish with smooth pressure.'),
      cooldown(9),
    ],
  },
];
