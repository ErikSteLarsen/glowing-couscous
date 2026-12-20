import type { CatalogWorkout } from '../types.ts';
import { warmup, work, easy, cooldown } from './threshold-steps.ts';

export const overUnderWorkouts: CatalogWorkout[] = [
  {
    slug: 'hinge-and-hush',
    name: 'Hinge and Hush',
    category: 'over-under',
    level: 'beginner',
    summary: 'Short lifts to 105% FTP teach you to settle back into 95% without coasting.',
    tags: ['indoor', 'build', 'pacing'],
    items: [
      warmup(12, 82),
      {
        repeat: 4,
        steps: [
          work(2.5, 95, [85, 95]),
          work(0.5, 105, [88, 98]),
          work(1.5, 95, [85, 95]),
          easy(2.25, 50),
        ],
      },
      cooldown(6),
    ],
  },
  {
    slug: 'two-ink-colors',
    name: 'Two Ink Colors',
    category: 'over-under',
    level: 'intermediate',
    summary: 'Five sets alternate 88% and 110% FTP with short overs and longer unders.',
    tags: ['indoor', 'race-prep', 'surges'],
    items: [
      warmup(11, 82),
      {
        repeat: 5,
        steps: [
          work(2, 88, [85, 95]),
          work(0.5, 110, [90, 100]),
          work(1.5, 88, [85, 95]),
          work(0.5, 110, [90, 100]),
          work(0.5, 88, [85, 95]),
          easy(1.5, 50),
        ],
      },
      cooldown(6.5),
    ],
  },
  {
    slug: 'notched-axle',
    name: 'Notched Axle',
    category: 'over-under',
    level: 'intermediate',
    summary: 'Three sets of paired overs at 106% FTP are linked by steady work at 92%.',
    tags: ['indoor', 'build', 'race-prep', 'pacing'],
    items: [
      warmup(13, 83),
      {
        repeat: 3,
        steps: [
          work(2, 92, [85, 95]),
          work(1, 106, [90, 100]),
          work(2, 92, [85, 95]),
          work(1, 106, [90, 100]),
          work(2, 92, [85, 95]),
          easy(4),
        ],
      },
      cooldown(6),
    ],
  },
  {
    slug: 'relay-of-shadows',
    name: 'Relay of Shadows',
    category: 'over-under',
    level: 'intermediate',
    summary: 'Four blocks progress from a short lift to a longer push while keeping the unders steady.',
    tags: ['indoor', 'build', 'race-prep', 'surges'],
    items: [
      warmup(12, 83),
      {
        repeat: 4,
        steps: [
          work(2, 91, [85, 95]),
          work(0.75, 111, [90, 100]),
          work(2.75, 91, [85, 95]),
          work(1.5, 106, [88, 98]),
          easy(3.5, 50),
        ],
      },
      cooldown(6),
    ],
  },
  {
    slug: 'braided-ballast',
    name: 'Braided Ballast',
    category: 'over-under',
    level: 'advanced',
    summary: 'Three long sets weave 95% and 105% FTP with minimal time away from threshold.',
    tags: ['indoor', 'long', 'build', 'race-prep'],
    items: [
      warmup(13, 84),
      {
        repeat: 3,
        steps: [
          work(2, 95, [86, 96]),
          work(1, 105, [89, 99]),
          work(3, 95, [86, 96]),
          work(1, 105, [89, 99]),
          work(3, 95, [86, 96]),
          work(1, 105, [89, 99]),
          work(3, 95, [86, 96]),
          easy(4),
        ],
      },
      cooldown(8),
    ],
  },
  {
    slug: 'needle-switchback',
    name: 'Needle Switchback',
    category: 'over-under',
    level: 'advanced',
    summary: 'Four twelve-minute sets use repeated 110% pushes to rehearse surges on rolling roads.',
    tags: ['indoor', 'long', 'race-prep', 'surges'],
    items: [
      warmup(14, 83),
      {
        repeat: 4,
        steps: [
          work(4, 88, [85, 95]),
          work(1, 110, [90, 100]),
          work(3, 88, [85, 95]),
          work(1, 110, [90, 100]),
          work(3, 88, [85, 95]),
          easy(4.5),
        ],
      },
      cooldown(10),
    ],
  },
  {
    slug: 'breakwater-echo',
    name: 'Breakwater Echo',
    category: 'over-under',
    level: 'advanced',
    summary: 'Two sets of rolling efforts are separated by a long endurance stretch.',
    tags: ['indoor', 'long', 'race-prep', 'durability'],
    items: [
      warmup(12, 81),
      work(20, 66, [83, 93]),
      {
        repeat: 3,
        steps: [
          work(4, 90, [85, 95]),
          work(1, 108, [90, 100]),
          work(1, 90, [85, 95]),
        ],
      },
      easy(4),
      work(26, 67, [83, 93]),
      {
        repeat: 3,
        steps: [
          work(3.5, 90, [85, 95]),
          work(1, 108, [90, 100]),
          work(1.5, 90, [85, 95]),
        ],
      },
      work(14, 64, [83, 93]),
      cooldown(8),
    ],
  },
];
