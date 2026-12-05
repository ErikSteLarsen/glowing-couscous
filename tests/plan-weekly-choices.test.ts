import test from 'node:test';
import assert from 'node:assert/strict';

import { createAthletePlannerService } from '../lib/athlete-planner-service.ts';
import { getBuiltInPlan } from '../lib/plan-catalog/index.ts';
import { defaultSlotPattern, selectPlanWorkouts, weeklyChoices } from '../lib/plan-catalog/selection.ts';
import { choicesForWeek, expandTemplateRoutine, parseTemplateRoutine, routineSlots, validateWeeklyChoices, type RoutineEntry } from '../lib/template-routine.ts';
import { createTemplateService } from '../lib/template-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const days = (start: string, count: number) => Array.from({ length: count }, (_, index) => {
  const date = new Date(`${start}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + index);
  return date.toISOString().slice(0, 10);
});
const block = { kind: 'work', zone: 2, durationSec: 600, reps: null, targetType: null, targetLow: null, targetHigh: null, note: null, sortOrder: 0 };
const entry = (weekday: number, title: string, choiceGroup?: number): RoutineEntry => ({
  weekday, catalogWorkoutSlug: title, title, sport: 'RUNNING', summary: null, sportMetricsJson: null, blocks: [block],
  ...(choiceGroup === undefined ? {} : { choiceGroup }),
});

test('alternatives on a day form one slot where the first was saved; extra workouts stay separate', () => {
  const slots = routineSlots([entry(1, 'Swim'), entry(1, 'Run A', 3), entry(2, 'Bike'), entry(1, 'Run B', 3), entry(1, 'Run C', 3), entry(1, 'Core')]);
  assert.deepEqual(slots.map(slot => [slot.id, slot.weekday, slot.entries.map(option => option.entry.title)]), [
    ['entry-0', 1, ['Swim']],
    ['entry-1', 1, ['Run A', 'Run B', 'Run C']],
    ['entry-2', 2, ['Bike']],
    ['entry-5', 1, ['Core']],
  ]);
});

test('routines saved before choices parse and expand unchanged', () => {
  const routine = parseTemplateRoutine(JSON.stringify({ version: 1, entries: [entry(0, 'Easy'), entry(0, 'Strides')] }));
  assert.ok(routine);
  assert.deepEqual(expandTemplateRoutine(routine, days('2026-12-07', 7)).map(({ date, entry: placed }) => [date, placed.title]), [
    ['2026-12-07', 'Easy'], ['2026-12-07', 'Strides'],
  ]);
  assert.equal(parseTemplateRoutine(JSON.stringify({ version: 1, entries: [{ ...entry(0, 'Easy'), choiceGroup: -1 }] })), null);
});

test('a template places one alternative per week from its weekly choices', () => {
  const routine = { version: 1 as const, entries: [entry(1, 'Run A', 0), entry(1, 'Run B', 0), entry(1, 'Run C', 0), entry(3, 'Bike')] };
  const dates = days('2026-12-07', 21);
  const placed = expandTemplateRoutine(routine, dates, { 'entry-0': ['entry-2', 'entry-0', 'entry-1'] });
  assert.deepEqual(placed.map(({ date, entry: item }) => [date, item.title]), [
    ['2026-12-08', 'Run C'], ['2026-12-10', 'Bike'],
    ['2026-12-15', 'Run A'], ['2026-12-17', 'Bike'],
    ['2026-12-22', 'Run B'], ['2026-12-24', 'Bike'],
  ]);
  const slots = routineSlots(routine.entries).map(({ id, entries }) => ({ id, options: entries }));
  assert.equal(validateWeeklyChoices(slots, { 'entry-0': ['entry-2', 'entry-0', 'entry-1'] }, 3), null);
  assert.ok(validateWeeklyChoices(slots, { 'entry-0': ['entry-2', 'entry-0'] }, 3), 'one pick per week');
  assert.ok(validateWeeklyChoices(slots, { 'entry-0': ['entry-3', 'entry-0', 'entry-1'] }, 3), 'an option of another slot');
  assert.ok(validateWeeklyChoices(slots, { missing: 'entry-0' }, 3));
  assert.deepEqual(choicesForWeek({ a: ['x', 'y'], b: 'z' }, 1), { a: 'y', b: 'z' });
});

test('Tuesday run intervals rotate week by week; optional recovery keeps its rest suggestion', () => {
  const plan = getBuiltInPlan('triathlon-build');
  assert.ok(plan);
  const choices = weeklyChoices(plan.slots, 4, {}, {});
  assert.deepEqual(choices['run-intervals-75'], [
    'run-intervals-75-5x8-lt2', 'run-intervals-75-8x4-lt2', 'run-intervals-75-40-20-vo2', 'run-intervals-75-5x8-lt2',
  ]);
  assert.deepEqual(choices['monday-recovery'], ['rest', 'rest', 'rest', 'rest']);
  assert.equal(choices['swim-technique'], undefined, 'single-workout slots need no choice');
  const recovery = plan.slots.find(slot => slot.id === 'monday-recovery')!;
  assert.deepEqual(defaultSlotPattern(recovery), { always: 'rest' });

  const fixed = weeklyChoices(plan.slots, 3, { 'run-intervals-75': { always: 'run-intervals-75-8x4-lt2' } }, { 'run-intervals-75': { 2: 'run-intervals-75-40-20-vo2' } });
  assert.deepEqual(fixed['run-intervals-75'], ['run-intervals-75-8x4-lt2', 'run-intervals-75-8x4-lt2', 'run-intervals-75-40-20-vo2']);
  const secondWeek = selectPlanWorkouts(plan.slots, choicesForWeek(choices, 1));
  assert.equal(secondWeek.find(({ slotId }) => slotId === 'run-intervals-75')?.option.id, 'run-intervals-75-8x4-lt2');
});

test('built-in plans place a different chosen workout each week and reject a wrong week count', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const owner = await db.user.create({ data: { email: 'weekly-choices@example.test' } });
    const planner = createAthletePlannerService({ db });
    const dates = days('2026-12-07', 21);
    const runs = ['run-intervals-75-5x8-lt2', 'run-intervals-75-8x4-lt2', 'run-intervals-75-40-20-vo2'];
    const input = { sourceKind: 'built-in-plan', sourceId: 'triathlon-essentials', version: 1, dates, requestKey: 'weekly-choices', choices: { 'run-intervals-75': runs } };
    assert.equal((await planner.placeSource(owner.id, { ...input, choices: { 'run-intervals-75': runs.slice(0, 2) } })).ok, false);
    assert.ok((await planner.placeSource(owner.id, input)).ok);
    const tuesdays = await db.session.findMany({ where: { sport: 'RUNNING' }, orderBy: { date: 'asc' } });
    assert.deepEqual(tuesdays.map(session => [session.date!.toISOString().slice(0, 10), session.catalogWorkoutSlug]), [
      ['2026-12-08', runs[0]], ['2026-12-15', runs[1]], ['2026-12-22', runs[2]],
    ]);
  });
});

test('saved plans keep their options and place the weekly picks', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const owner = await db.user.create({ data: { email: 'template-choices@example.test' } });
    const templates = createTemplateService({ db });
    const planner = createAthletePlannerService({ db });
    assert.equal((await templates.saveForOwner(owner.id, {
      name: 'Rotating run',
      entries: [
        { weekday: 1, choiceGroup: 0, catalogWorkoutSlug: 'run-intervals-75-5x8-lt2' },
        { weekday: 1, choiceGroup: 0, catalogWorkoutSlug: 'run-intervals-75-8x4-lt2' },
        { weekday: 1, catalogWorkoutSlug: 'swim-technique' },
      ],
    })).error, null);
    const [template] = await templates.listForOwner(owner.id);
    const routine = parseTemplateRoutine(template.routineJson);
    assert.deepEqual(routine?.entries.map(item => item.choiceGroup), [0, 0, undefined]);

    const dates = days('2026-12-07', 14);
    assert.equal((await planner.placeSource(owner.id, { sourceKind: 'template', sourceId: template.id, dates, requestKey: 'bad', choices: { 'entry-0': ['entry-2', 'entry-0'] } })).ok, false);
    assert.ok((await planner.placeSource(owner.id, { sourceKind: 'template', sourceId: template.id, dates, requestKey: 'good', choices: { 'entry-0': ['entry-1', 'entry-0'] } })).ok);
    const sessions = await db.session.findMany({ orderBy: [{ date: 'asc' }, { id: 'asc' }] });
    assert.deepEqual(sessions.map(session => [session.date!.toISOString().slice(0, 10), session.catalogWorkoutSlug]), [
      ['2026-12-08', 'run-intervals-75-8x4-lt2'], ['2026-12-08', 'swim-technique'],
      ['2026-12-15', 'run-intervals-75-5x8-lt2'], ['2026-12-15', 'swim-technique'],
    ]);
  });
});
