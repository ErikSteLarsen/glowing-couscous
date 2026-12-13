import type { IntervalSet } from './fields.ts';
import { createStep, easyBetween, repeat, type CreatorNode } from './tree.ts';

const steady = (duration: number, power: number) => createStep('steady', duration, power);
const warmup = () => createStep('ramp', 600, 50, 75, 'warmup');
const cooldown = () => createStep('ramp', 600, 65, 45, 'cooldown');

export const templates: { name: string; description: string; items: () => CreatorNode[] }[] = [
  { name: 'Sweet spot', description: '3 × 12 min @ 90%, 4 min easy', items: () => [warmup(), repeat(3, [steady(720, 90)], easyBetween(240, 55)), cooldown()] },
  { name: 'Threshold', description: '2 × 20 min @ 98%, 5 min easy', items: () => [warmup(), repeat(2, [steady(1200, 98)], easyBetween(300, 55)), cooldown()] },
  { name: 'VO2 max', description: '5 × 3 min @ 115%, 3 min easy', items: () => [warmup(), repeat(5, [steady(180, 115)], easyBetween(180)), cooldown()] },
  { name: '30/15s', description: '2 × 10 × 30 s @ 120% / 15 s', items: () => [warmup(), repeat(2, [repeat(10, [steady(30, 120)], easyBetween(15))], easyBetween(300, 55)), cooldown()] },
  { name: 'Over-unders', description: '3 × (2 min @ 95%, 1 @ 105%)', items: () => [warmup(), repeat(3, [repeat(3, [steady(120, 95), steady(60, 105)])], easyBetween(240, 55)), cooldown()] },
  { name: 'Endurance', description: '60 min @ 68%', items: () => [
    createStep('ramp', 300, 50, 65, 'warmup'), steady(3600, 68), createStep('ramp', 300, 60, 45, 'cooldown'),
  ] },
];

export const intervalPresets: { name: string; description: string; values: Pick<IntervalSet, 'reps' | 'workLength' | 'workPower' | 'restLength' | 'restPower'> }[] = [
  { name: 'Short', description: '10 × 30 s / 15 s', values: { reps: 10, workLength: 30, workPower: 120, restLength: 15, restPower: 50 } },
  { name: 'VO2', description: '5 × 3 min / 3 min', values: { reps: 5, workLength: 180, workPower: 115, restLength: 180, restPower: 50 } },
  { name: 'Threshold', description: '3 × 10 min / 5 min', values: { reps: 3, workLength: 600, workPower: 95, restLength: 300, restPower: 50 } },
  { name: 'Sweet spot', description: '3 × 12 min / 4 min', values: { reps: 3, workLength: 720, workPower: 90, restLength: 240, restPower: 55 } },
];

export const pieces = {
  set: { label: 'Interval set…', description: 'Reps of work and rest, with optional sets' },
  warmup: { label: 'Warm-up', description: '10 min ramp, 50 → 75%', make: warmup },
  cooldown: { label: 'Cool-down', description: '10 min ramp, 65 → 45%', make: cooldown },
  steady: { label: 'Steady', description: 'Hold one power', make: () => steady(300, 75) },
  rest: { label: 'Easy', description: 'Easy spinning, 5 min', make: () => createStep('rest', 300, 50) },
  ramp: { label: 'Ramp', description: 'Power rises or falls', make: () => createStep('ramp', 300, 60, 90) },
  free: { label: 'Free ride', description: 'Ride by feel', make: () => createStep('free', 600, 60) },
  repeat: { label: 'Repeat group', description: 'Build a repeat one step at a time', make: () => repeat(4, [steady(120, 105)], easyBetween(120)) },
};

export type Piece = keyof typeof pieces;
