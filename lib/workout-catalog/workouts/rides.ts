import type { CatalogCategory, CatalogItem, CatalogLevel, CatalogStep, CatalogWorkout } from '../types.ts';

/** LT2 and VO2 interval rides plus steady endurance rides. */

type Effort = [lowPct: number, highPct: number];
const EASY: Effort = [55, 60];
const ENDURANCE: Effort = [62, 70];
const THRESHOLD: Effort = [94, 98];
const VO2: Effort = [112, 118];

function step(kind: CatalogStep['kind'], durationSec: number, [lowPct, highPct]: Effort, cue: string): CatalogStep {
  return { kind, durationSec, lowPct, highPct, cue };
}

function totalSec(items: CatalogItem[]): number {
  return items.reduce((sum, item) => sum + ('repeat' in item
    ? item.repeat * item.steps.reduce((inner, entry) => inner + entry.durationSec, 0)
    : item.durationSec), 0);
}

type Details = { category: CatalogCategory; level: CatalogLevel; summary: string; description: string[]; tags: string[] };

function define(slug: string, name: string, details: Details, items: CatalogItem[]): CatalogWorkout {
  return { slug, name, ...details, description: details.description.join('\n\n'), items };
}

const EASY_CUE = 'Spin easily.';
const WARMUP: Effort = [45, 75];
const COOLDOWN: Effort = [40, 55];

const thresholdNote = 'Threshold here means your second lactate threshold (LT2): the hardest effort you can hold steady while breathing stays under control. Finish the last effort feeling that you could have done one more.';
const vo2Note = 'The short recoveries keep your oxygen uptake high. Start the first set slightly easier than you think you need to, so the last set is as strong as the first.';

type Set = { key: string; category: 'threshold' | 'vo2max'; label: string; level: CatalogLevel; summary: string; items: CatalogItem[] };

function thresholdRepeat(repeat: number, minutes: number, easy: string): CatalogItem {
  return { repeat, steps: [
    step('work', minutes * 60, THRESHOLD, 'Hold a controlled threshold effort.'),
    step('recovery', 120, EASY, `Recover. ${easy}`),
  ] };
}

function shortRepeats(repeat: number, onSec: number, offSec: number, easy: string): CatalogItem[] {
  const set: CatalogItem = { repeat, steps: [
    step('work', onSec, VO2, 'Hard, but repeatable.'),
    step('recovery', offSec, EASY, 'Back off.'),
  ] };
  const rest = step('recovery', 180, EASY, `Recover between sets. ${easy}`);
  return [set, rest, set, rest, set];
}

const bikeSets: Set[] = [
  { key: '5x10-lt2', category: 'threshold', label: '5 × 10 min', level: 'intermediate', summary: 'Five 10-minute threshold efforts with 2-minute recoveries.', items: [thresholdRepeat(5, 10, EASY_CUE)] },
  { key: '6x10-lt2', category: 'threshold', label: '6 × 10 min', level: 'advanced', summary: 'Six 10-minute threshold efforts with 2-minute recoveries.', items: [thresholdRepeat(6, 10, EASY_CUE)] },
  { key: '8-and-4-lt2', category: 'threshold', label: '4 × 8 min + 4 × 4 min', level: 'advanced', summary: 'Four 8-minute and four 4-minute threshold efforts with 2-minute recoveries.', items: [thresholdRepeat(4, 8, EASY_CUE), thresholdRepeat(4, 4, EASY_CUE)] },
  { key: '45-15-vo2', category: 'vo2max', label: '45/15', level: 'advanced', summary: 'Three sets of twelve 45-second hard efforts with 15 seconds easy between them.', items: shortRepeats(12, 45, 15, EASY_CUE) },
];

function intervals(minutes: number, extended: boolean, set: Set): CatalogWorkout {
  const [warmupSec, fullCooldownSec] = [720, 480];
  const spareSec = minutes * 60 - warmupSec - fullCooldownSec - totalSec(set.items);
  // The set already ends with an easy recovery, so a tight session takes it out of the cool-down.
  const cooldownSec = fullCooldownSec + Math.min(0, spareSec);
  const name = `${set.category === 'threshold' ? 'Threshold' : 'VO2 Max'} Ride ${set.label}${extended ? ' Extended' : ''}`;
  return define(`bike-intervals-${minutes}-${set.key}`, name, {
    category: set.category,
    level: set.level,
    summary: set.summary,
    description: [
      set.category === 'threshold' ? thresholdNote : vo2Note,
      extended ? `This is the longer version: the same intervals inside ${minutes} minutes, with more easy riding after the main set.` : '',
    ].filter(Boolean),
    tags: ['intervals', set.category === 'threshold' ? 'lt2' : 'vo2'],
  }, [
    step('warmup', warmupSec, WARMUP, `${EASY_CUE} Build gradually towards the first effort.`),
    ...set.items,
    ...(spareSec > 0 ? [step('recovery', spareSec, EASY, EASY_CUE)] : []),
    step('cooldown', cooldownSec, COOLDOWN, EASY_CUE),
  ]);
}

function steady(slug: string, name: string, minutes: number, effort: Effort, category: CatalogCategory, level: CatalogLevel, summary: string, description: string[], tags: string[] = []): CatalogWorkout {
  return define(slug, name, { category, level, summary, description, tags: ['steady', ...tags] }, [
    step('work', minutes * 60, effort, summary),
  ]);
}

export const rideWorkouts: CatalogWorkout[] = [
  ...bikeSets.map((set) => intervals(90, false, set)),
  ...bikeSets.map((set) => intervals(120, true, set)),
  steady('recovery-ride', 'Recovery Ride', 45, EASY, 'recovery', 'beginner', 'A very easy ride to loosen up between harder days.', ['Keep the pressure on the pedals light the whole way. You should be able to chat without pausing for breath.', 'Extend it to 60 minutes if you feel fresh.']),
  steady('easy-ride', 'Easy Ride', 75, EASY, 'endurance', 'beginner', 'A relaxed ride that adds volume without adding fatigue.', ['Stay relaxed and keep the effort low, even when it feels too easy.', 'Anything from 45 to 90 minutes works.']),
  steady('long-ride', 'Long Ride', 120, ENDURANCE, 'endurance', 'intermediate', 'Two steady hours at an effort you could hold all day.', ['Settle in and keep the effort even. Eat and drink from the first half hour.', 'Anything from 90 to 150 minutes works.']),
];
