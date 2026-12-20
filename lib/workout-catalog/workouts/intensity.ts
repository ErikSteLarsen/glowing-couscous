import type { CatalogItem, CatalogRepeat, CatalogStep, CatalogWorkout } from '../types.ts';

function step(
  kind: CatalogStep['kind'],
  durationSec: number,
  lowPct: number,
  highPct: number,
  cadence: CatalogStep['cadence'],
  cue: string,
): CatalogStep {
  return { kind, durationSec, lowPct, highPct, cadence, cue };
}

function repeat(count: number, ...steps: CatalogStep[]): CatalogRepeat {
  return { repeat: count, steps };
}

function easy(seconds: number, pct = 50): CatalogStep {
  return step('recovery', seconds, pct, pct, [80, 95], 'Pedal lightly and let your breathing settle.');
}

function aerobic(seconds: number, pct: number, cue = 'Stay seated and keep the pressure even.'): CatalogStep {
  return step('work', seconds, pct, pct, [95, 105], cue);
}

function attack(seconds: number, pct: number, cue = 'Build power smoothly and hold it through the end.'): CatalogStep {
  return step('work', seconds, pct, pct, [95, 110], cue);
}

function sprint(seconds: number, low: number, high: number, standing = false): CatalogStep {
  return standing
    ? step('work', seconds, low, high, [85, 105], 'Rise smoothly from a rolling start and keep the bike steady.')
    : step('work', seconds, low, high, [100, 120], 'Stay seated and accelerate with quiet hips.');
}

function cruise(minutes: number, pct: number): CatalogStep {
  return step('work', minutes * 60, pct, pct, [85, 95], 'Settle into a smooth rhythm and hold the target.');
}

function warmup(rampMinutes: number, openers: number): CatalogItem[] {
  return [
    step('warmup', rampMinutes * 60, 45, 75, [80, 95], 'Build pressure gradually as your legs loosen up.'),
    repeat(
      openers,
      step('work', 20, 100, 100, [95, 105], 'Spin up smoothly for the opener.'),
      easy(100),
    ),
  ];
}

function cooldown(minutes: number): CatalogStep {
  return step('cooldown', minutes * 60, 40, 55, [75, 90], 'Ease the pressure down and keep turning the pedals.');
}

function intervals(count: number, work: CatalogStep, restSeconds: number, restPct = 50): CatalogRepeat {
  return repeat(count, work, easy(restSeconds, restPct));
}

function cycling(
  workout: CatalogWorkout,
  rampMinutes = 9,
  openers = 2,
  cooldownMinutes = 5,
): CatalogWorkout {
  return {
    ...workout,
    items: [...warmup(rampMinutes, openers), ...workout.items, cooldown(cooldownMinutes)],
  };
}

export const intensityWorkouts: CatalogWorkout[] = [
  cycling({
    slug: 'bellows-primer',
    name: 'Bellows Primer',
    category: 'vo2max',
    level: 'beginner',
    summary: 'Six gentle-entry 30/30s introduce the rhythm of high-aerobic work.',
    tags: ['indoor', 'short', 'build', 'time-crunched', 'microbursts'],
    items: [intervals(6, aerobic(30, 115), 30)],
  }, 8, 1, 4),
  cycling({
    slug: 'crosswind-bellows',
    name: 'Crosswind Bellows',
    category: 'vo2max',
    level: 'intermediate',
    summary: 'Two blocks of 30/30s build a repeatable high-aerobic rhythm.',
    tags: ['indoor', 'build', 'microbursts'],
    items: [intervals(7, aerobic(30, 118), 30), easy(240), intervals(9, aerobic(30, 121), 30)],
  }),
  cycling({
    slug: 'narrow-hinge',
    name: 'Narrow Hinge',
    category: 'vo2max',
    level: 'intermediate',
    summary: 'Two blocks of 40/20s test your ability to hold power on short recoveries.',
    tags: ['indoor', 'build', 'microbursts', 'erg-off'],
    items: [intervals(8, aerobic(40, 113), 20, 55), easy(300), intervals(9, aerobic(40, 115), 20, 55)],
  }),
  cycling({
    slug: 'close-grain',
    name: 'Close Grain',
    category: 'vo2max',
    level: 'advanced',
    summary: 'Three blocks of 30/15 microbursts keep the relief brief and the aerobic load high.',
    tags: ['indoor', 'build', 'microbursts', 'erg-off'],
    items: [
      intervals(9, aerobic(30, 119), 15, 55),
      easy(240),
      intervals(11, aerobic(30, 119), 15, 55),
      easy(240),
      intervals(8, aerobic(30, 121), 15, 55),
    ],
  }),
  cycling({
    slug: 'three-minute-switchbacks',
    name: 'Three-Minute Switchbacks',
    category: 'vo2max',
    level: 'intermediate',
    summary: 'Four three-minute climbs develop even pacing above threshold.',
    tags: ['indoor', 'build', 'climbing'],
    items: [intervals(4, aerobic(180, 113), 150)],
  }),
  cycling({
    slug: 'four-minute-ridge',
    name: 'Four-Minute Ridge',
    category: 'vo2max',
    level: 'intermediate',
    summary: 'Four four-minute efforts build sustained high-aerobic power.',
    tags: ['indoor', 'build', 'climbing'],
    items: [intervals(4, aerobic(240, 111), 210)],
  }),
  cycling({
    slug: 'long-roof',
    name: 'Long Roof',
    category: 'vo2max',
    level: 'advanced',
    summary: 'Five five-minute efforts extend time spent at a demanding aerobic output.',
    tags: ['indoor', 'build', 'long'],
    items: [intervals(5, aerobic(300, 108), 240)],
  }),
  cycling({
    slug: 'twin-minute-gantries',
    name: 'Twin-Minute Gantries',
    category: 'vo2max',
    level: 'advanced',
    summary: 'Eight two-minute efforts accumulate high-aerobic work in two groups.',
    tags: ['indoor', 'build', 'race-prep'],
    items: [intervals(4, aerobic(120, 118), 90), easy(210), intervals(4, aerobic(120, 120), 90)],
  }),
  cycling({
    slug: 'falling-ridgeline',
    name: 'Falling Ridgeline',
    category: 'vo2max',
    level: 'advanced',
    summary: 'Two descending pyramids trade interval length for power as each set unfolds.',
    tags: ['indoor', 'build', 'pyramid', 'long'],
    items: [
      repeat(2, aerobic(240, 107), easy(150), aerobic(180, 111), easy(120),
        aerobic(120, 116), easy(90), aerobic(60, 124), easy(240)),
      cruise(10, 65),
    ],
  }),
  cycling({
    slug: 'quick-lit-climb',
    name: 'Quick-Lit Climb',
    category: 'vo2max',
    level: 'advanced',
    summary: 'Five hard-start efforts open briskly before settling into sustained VO2 power.',
    tags: ['indoor', 'build', 'hard-start', 'erg-off'],
    items: [
      repeat(5, aerobic(25, 125, 'Open firmly and leave room to settle.'),
        aerobic(185, 109, 'Ease into steady power and keep your cadence.'), easy(210)),
    ],
  }),
  cycling({
    slug: 'vented-plateau',
    name: 'Vented Plateau',
    category: 'vo2max',
    level: 'advanced',
    summary: 'Six four-minute efforts anchor a long ride with endurance before and after.',
    tags: ['indoor', 'long', 'build', 'endurance'],
    items: [cruise(15, 65), intervals(6, aerobic(240, 109), 150), cruise(13, 63)],
  }),
  cycling({
    slug: 'minute-matchsticks',
    name: 'Minute Matchsticks',
    category: 'anaerobic',
    level: 'intermediate',
    summary: 'Five hard one-minute efforts build anaerobic capacity with generous recovery.',
    tags: ['indoor', 'build', 'anaerobic-capacity'],
    items: [intervals(5, attack(60, 133), 180)],
  }),
  cycling({
    slug: 'furnace-drafts',
    name: 'Furnace Drafts',
    category: 'anaerobic',
    level: 'advanced',
    summary: 'Two small clusters of hard minutes train repeatability at race-attack power.',
    tags: ['indoor', 'build', 'race-prep', 'erg-off'],
    items: [intervals(3, attack(60, 138), 150), easy(300), intervals(3, attack(60, 142), 150)],
  }),
  cycling({
    slug: 'ten-second-airlock',
    name: 'Ten-Second Airlock',
    category: 'anaerobic',
    level: 'advanced',
    summary: 'Two tightly capped 20/10 sets rehearse hard surges on little recovery.',
    tags: ['indoor', 'short', 'peak', 'erg-off', 'microbursts'],
    items: [intervals(5, attack(20, 140), 10), easy(420), intervals(5, attack(20, 145), 10)],
  }),
  cycling({
    slug: 'copper-shears',
    name: 'Copper Shears',
    category: 'anaerobic',
    level: 'intermediate',
    summary: 'Six forty-five-second efforts train controlled accelerations with ample reset time.',
    tags: ['indoor', 'build', 'race-prep', 'erg-off'],
    items: [intervals(6, attack(45, 140), 165)],
  }),
  cycling({
    slug: 'sliding-fuse',
    name: 'Sliding Fuse',
    category: 'anaerobic',
    level: 'advanced',
    summary: 'Two descending sets move from a sustained attack to a sharper finish.',
    tags: ['indoor', 'race-prep', 'pyramid', 'erg-off'],
    items: [
      repeat(2, attack(60, 131), easy(180), attack(40, 147), easy(170), attack(25, 158), easy(245)),
    ],
  }),
  cycling({
    slug: 'last-lap-matches',
    name: 'Last-Lap Matches',
    category: 'anaerobic',
    level: 'advanced',
    summary: 'Seven hard minutes test whether race-attack power holds up after steady riding.',
    tags: ['indoor', 'long', 'race-prep', 'erg-off'],
    items: [cruise(19, 66), intervals(7, attack(60, 135), 180), cruise(13, 64)],
  }),
  cycling({
    slug: 'rolling-toe-in',
    name: 'Rolling Toe-In',
    category: 'sprint',
    level: 'beginner',
    summary: 'Four seated ten-second accelerations teach smooth sprint mechanics.',
    tags: ['indoor', 'short', 'build', 'sprint', 'erg-off'],
    items: [intervals(4, sprint(10, 150, 175), 170)],
  }),
  cycling({
    slug: 'pedal-rise',
    name: 'Pedal Rise',
    category: 'sprint',
    level: 'intermediate',
    summary: 'Five ten-second standing sprints sharpen the transition out of the saddle.',
    tags: ['indoor', 'build', 'sprint', 'standing', 'erg-off'],
    items: [intervals(5, sprint(10, 180, 220, true), 230)],
  }),
  cycling({
    slug: 'flywheel-strike',
    name: 'Flywheel Strike',
    category: 'sprint',
    level: 'advanced',
    summary: 'Six ten-second seated sprints pair fast cadence with full easy resets.',
    tags: ['indoor', 'peak', 'sprint', 'erg-off'],
    items: [intervals(6, sprint(10, 220, 300), 260)],
  }),
  cycling({
    slug: 'gantry-launch',
    name: 'Gantry Launch',
    category: 'sprint',
    level: 'advanced',
    summary: 'Five fifteen-second standing launches rehearse a strong acceleration from a rolling gear.',
    tags: ['indoor', 'race-prep', 'sprint', 'standing', 'erg-off'],
    items: [intervals(5, sprint(15, 195, 250, true), 285)],
  }),
  cycling({
    slug: 'high-gear-release',
    name: 'High Gear Release',
    category: 'sprint',
    level: 'advanced',
    summary: 'Four controlled twenty-second standing sprints develop the ability to carry an acceleration.',
    tags: ['indoor', 'race-prep', 'sprint', 'standing', 'erg-off'],
    items: [intervals(4, sprint(20, 160, 200, true), 340), cruise(8, 63)],
  }),
  cycling({
    slug: 'two-gear-sparks',
    name: 'Two-Gear Sparks',
    category: 'sprint',
    level: 'intermediate',
    summary: 'Seated and standing sprint blocks let you practice both kinds of launch.',
    tags: ['indoor', 'build', 'sprint', 'standing', 'erg-off'],
    items: [intervals(3, sprint(10, 170, 210), 200), easy(180), intervals(3, sprint(10, 175, 215, true), 230)],
  }),
  cycling({
    slug: 'quiet-road-sparks',
    name: 'Quiet Road Sparks',
    category: 'mixed',
    level: 'beginner',
    summary: 'Four controlled seated accelerations break up an easy endurance ride.',
    tags: ['indoor', 'endurance', 'sprint', 'erg-off'],
    items: [cruise(8, 64), repeat(4, cruise(4, 66), sprint(10, 150, 175), easy(110))],
  }),
  cycling({
    slug: 'corner-exit-thread',
    name: 'Corner Exit Thread',
    category: 'mixed',
    level: 'intermediate',
    summary: 'Two simulated criterium blocks alternate short corner exits with steady pressure and easy floats.',
    tags: ['indoor', 'race-prep', 'criterium', 'erg-off'],
    items: [
      repeat(6, attack(15, 150), cruise(1, 86), easy(45, 60)),
      easy(360),
      repeat(7, attack(15, 155), cruise(1, 88), easy(45, 60)),
    ],
  }),
  cycling({
    slug: 'headland-relay',
    name: 'Headland Relay',
    category: 'mixed',
    level: 'intermediate',
    summary: 'Endurance riding frames a series of controlled attacks and tempo pulls.',
    tags: ['indoor', 'long', 'build', 'race-prep', 'erg-off'],
    items: [
      cruise(18, 65),
      repeat(5, attack(30, 130), cruise(3, 86), easy(150, 55)),
      cruise(12, 65),
    ],
  }),
  cycling({
    slug: 'outer-ring-rehearsal',
    name: 'Outer Ring Rehearsal',
    category: 'mixed',
    level: 'advanced',
    summary: 'Two criterium blocks punctuate a two-hour endurance ride with repeated corner accelerations.',
    tags: ['indoor', 'long', 'race-prep', 'criterium', 'erg-off'],
    items: [
      cruise(24, 66),
      repeat(7, attack(20, 150), cruise(1, 87), easy(40, 58)),
      easy(360),
      cruise(16, 66),
      repeat(7, attack(20, 155), cruise(1, 89), easy(40, 58)),
      easy(360),
      cruise(22, 65),
    ],
  }),
  cycling({
    slug: 'far-marker-finale',
    name: 'Far Marker Finale',
    category: 'mixed',
    level: 'advanced',
    summary: 'A two-hour road-race simulation pairs sustained pulls with late attacks and a finish sprint.',
    tags: ['indoor', 'long', 'race-prep', 'sprint', 'erg-off'],
    items: [
      cruise(32, 66),
      repeat(3, attack(60, 130), cruise(5, 84), aerobic(120, 110), cruise(4, 77), easy(300, 55)),
      cruise(14, 64),
      sprint(15, 180, 225),
      easy(285),
    ],
  }),
];
