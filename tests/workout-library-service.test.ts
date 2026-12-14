import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';

const validDraft = {
  sport: 'BIKING',
  title: 'Steady ride',
  summary: 'A standalone workout',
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

  assert.deepEqual(where, {
    athleteId: 2,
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
  assert.equal(lookup?.athleteId, 2);
});

test('workout library replays a legacy receipt containing FTP and threshold HR', async () => {
  const payloadHash = createHash('sha256').update(JSON.stringify({
    athleteId: 7, planId: null, date: null, timeLabel: null, templateId: null,
    sport: 'BIKING', title: validDraft.title, summary: validDraft.summary,
    sportMetricsJson: '{"ftp":250,"thresholdHr":170}',
    status: 'planned', source: 'athlete-library', adjusted: false,
    blocks: { create: [{
      kind: 'work', zone: 3, durationSec: 1800, reps: null, targetType: null, targetMode: 'absolute',
      targetReference: null, targetLow: null, targetHigh: null, targetLowDecimal: null, targetHighDecimal: null,
      note: 'Stay controlled', skipped: false, sortOrder: 0,
    }] },
  })).digest('hex');
  const updatedAt = new Date('2026-12-14T09:00:00.000Z');
  const service = createWorkoutLibraryService({
    db: {
      workoutSaveRequest: { async findUnique() { return { payloadHash, sessionId: 12 }; } },
      session: { async findFirst() { return { id: 12, updatedAt }; } },
    } as never,
  });
  const retry = { ...validDraft, requestKey: 'original-workout-save', sportMetrics: { ftp: '250', thresholdHr: 170 } };

  assert.deepEqual(await service.saveForOwner(7, retry), { ok: true, sessionId: 12, updatedAt: updatedAt.toISOString() });
  const conflict = await service.saveForOwner(7, { ...retry, title: 'A different workout' });
  assert.ok(!conflict.ok && conflict.status === 409);
});
