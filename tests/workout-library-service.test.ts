import test from 'node:test';
import assert from 'node:assert/strict';

import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';

const validDraft = {
  sport: 'BIKING',
  title: 'Steady ride',
  summary: 'A standalone workout',
  templateId: null,
  scheduledDate: null,
  blocks: [
    {
      kind: 'work',
      zone: 3,
      durationSec: 1800,
      reps: null,
      target: null,
      note: 'Stay controlled',
    },
  ],
};

test('workout library only lists truly standalone sessions', async () => {
  let where: Record<string, unknown> | undefined;
  const service = createWorkoutLibraryService({
    db: {
      session: {
        async findMany(args: { where: Record<string, unknown> }) {
          where = args.where;
          return [];
        },
      },
    } as never,
  });

  await service.listForOwner(2);

  // Saved workouts in other sports from before the cycling refocus never reach the list.
  assert.deepEqual(where, {
    athleteId: 2,
    sport: 'BIKING',
    planId: null,
    date: null,
    source: { not: 'athlete-started' },
  });
});

test('workout library saves a source-owned standalone session', async () => {
  let createdData: Record<string, unknown> | undefined;
  const service = createWorkoutLibraryService({
    db: {
      session: {
        async create(args: { data: Record<string, unknown> }) {
          createdData = args.data;
          return { id: 12 };
        },
      },
    } as never,
  });

  const result = await service.saveForOwner(7, validDraft);

  assert.deepEqual(result, { ok: true, sessionId: 12 });
  assert.equal(createdData?.athleteId, 7);
  assert.equal(createdData?.planId, null);
  assert.equal(createdData?.date, null);
});

test('workout library preserves relative zone precision beside the integer compatibility values', async () => {
  let blockData: Record<string, unknown> | undefined;
  const service = createWorkoutLibraryService({
    db: {
      session: {
        async create(args: { data: { blocks: { create: Array<Record<string, unknown>> } } }) {
          blockData = args.data.blocks.create[0];
          return { id: 14 };
        },
      },
    } as never,
  });

  await service.saveForOwner(7, {
    ...validDraft,
    blocks: [{
      ...validDraft.blocks[0],
      target: { metric: 'power', mode: 'relative', reference: 'ftp', low: 64.94, high: 75 },
    }],
  });

  assert.equal(blockData?.targetReference, 'ftp');
  assert.equal(blockData?.targetLow, 65);
  assert.equal(blockData?.targetHigh, 75);
  assert.equal(blockData?.targetLowDecimal, '64.94');
  assert.equal(blockData?.targetHighDecimal, '75');
});

test('workout library rejects routine lineage when authoring standalone workouts', async () => {
  let created = false;
  const service = createWorkoutLibraryService({
    db: {
      template: {
        async findFirst() {
          return null;
        },
      },
      session: {
        async create() {
          created = true;
          return { id: 13 };
        },
      },
    } as never,
  });

  const result = await service.saveForOwner(7, {
    ...validDraft,
    templateId: 99,
  });

  assert.deepEqual(result, { ok: false, error: 'Saved workouts cannot be linked to a training plan.', status: 400 });
  assert.equal(created, false);
});

test('workout library cannot edit a scheduled session as a standalone source', async () => {
  let lookup: Record<string, unknown> | undefined;
  const service = createWorkoutLibraryService({
    db: {
      session: {
        async findFirst(args: { where: Record<string, unknown> }) {
          lookup = args.where;
          return null;
        },
      },
    } as never,
  });

  const result = await service.saveForOwner(2, validDraft, 41);

  assert.deepEqual(result, { ok: false, error: 'Workout not found.', status: 404 });
  assert.equal(lookup?.date, null);
  assert.equal(lookup?.planId, null);
  assert.equal(lookup?.athleteId, 2);
  assert.equal(lookup?.sport, 'BIKING');
});
