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
          work(2.5, 95, [85, 95], 'Settle into a steady rhythm.'),
          work(0.5, 105, [88, 98], 'Lift gently for thirty seconds.'),
          work(1.5, 95, [85, 95], 'Return to firm pressure and keep turning the pedals.'),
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
          work(2, 88, [85, 95], 'Establish a calm baseline.'),
          work(0.5, 110, [90, 100], 'Lift firmly with smooth pedal pressure.'),
          work(1.5, 88, [85, 95], 'Settle back to the under while keeping cadence up.'),
          work(0.5, 110, [90, 100], 'Match the first lift.'),
          work(0.5, 88, [85, 95], 'Return to steady pressure before the easy spin.'),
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
          work(2, 92, [85, 95], 'Settle at a sustainable cadence.'),
          work(1, 106, [90, 100], 'Bring the power up smoothly.'),
          work(2, 92, [85, 95], 'Keep the pedals turning as the pressure drops.'),
          work(1, 106, [90, 100], 'Reproduce the first over.'),
          work(2, 92, [85, 95], 'Finish at the under target.'),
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
          work(2, 91, [85, 95], 'Settle into a rhythm you can recover your breath at.'),
          work(0.75, 111, [90, 100], 'Lift for forty-five seconds with smooth pressure.'),
          work(2.75, 91, [85, 95], 'Stay firm and let your breathing settle.'),
          work(1.5, 106, [88, 98], 'Pace the longer push from its first seconds.'),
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
          work(2, 95, [86, 96], 'Find a controlled starting cadence.'),
          work(1, 105, [89, 99], 'Lift smoothly through the first over.'),
          work(3, 95, [86, 96], 'Let breathing ease while holding pressure.'),
          work(1, 105, [89, 99], 'Repeat the lift without jumping.'),
          work(3, 95, [86, 96], 'Maintain a quiet upper body.'),
          work(1, 105, [89, 99], 'Make the last lift match the others.'),
          work(3, 95, [86, 96], 'Finish at the under target.'),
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
          work(4, 88, [85, 95], 'Settle into a sustainable under.'),
          work(1, 110, [90, 100], 'Bring power up decisively with smooth pressure.'),
          work(3, 88, [85, 95], 'Keep cadence up as breathing settles.'),
          work(1, 110, [90, 100], 'Match the first over.'),
          work(3, 88, [85, 95], 'Finish the set with even pressure.'),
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
      work(20, 66, [83, 93], 'Keep the effort light and start fueling.'),
      {
        repeat: 3,
        steps: [
          work(4, 90, [85, 95], 'Ride at a pace you can return to after the lift.'),
          work(1, 108, [90, 100], 'Lift smoothly and keep your shoulders relaxed.'),
          work(1, 90, [85, 95], 'Settle back into steady pressure.'),
        ],
      },
      easy(4),
      work(26, 67, [83, 93], 'Keep the middle stretch conversational.'),
      {
        repeat: 3,
        steps: [
          work(3.5, 90, [85, 95], 'Reestablish your rhythm on tired legs.'),
          work(1, 108, [90, 100], 'Match the earlier lifts.'),
          work(1.5, 90, [85, 95], 'Keep the pedals turning with even pressure.'),
        ],
      },
      work(14, 64, [83, 93], 'Ease back to light endurance.'),
      cooldown(8),
    ],
  },
];
