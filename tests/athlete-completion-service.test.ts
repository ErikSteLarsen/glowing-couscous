import test from 'node:test';
import assert from 'node:assert/strict';

import { createAthleteCompletionService } from '../lib/athlete-completion-service.ts';

const blocks = [
  {
    id: 1,
    kind: 'warmup',
    zone: 1,
    durationSec: 600,
    reps: null,
    targetType: null,
    targetLow: null,
    targetHigh: null,
  },
  {
    id: 2,
    kind: 'work',
    zone: 4,
    durationSec: 900,
    reps: 2,
    targetType: 'power',
    targetLow: 240,
    targetHigh: 260,
  },
];

function createDb(session: Record<string, unknown> | null) {
  const calls = {
    activityUpsert: undefined as unknown,
    sessionUpdate: undefined as unknown,
    blockDeleteMany: undefined as unknown,
  };
  const db = {
    session: {
      async findUnique() {
        return session;
      },
      // The service claims the row with updateMany, then attaches blocks with
      // update; record both as one merged session write.
      async updateMany(args: { where: { id: number }; data: Record<string, unknown> }) {
        calls.sessionUpdate = { where: { id: args.where.id }, data: args.data };
        return { count: 1 };
      },
      async update(args: { where: { id: number }; data: Record<string, unknown> }) {
        const prior = calls.sessionUpdate as { data: Record<string, unknown> } | undefined;
        calls.sessionUpdate = { where: args.where, data: { ...prior?.data, ...args.data } };
        return { id: 11 };
      },
    },
    block: {
      async deleteMany(args: unknown) {
        calls.blockDeleteMany = args;
        return { count: 1 };
      },
    },
    activity: {
      async upsert(args: unknown) {
        calls.activityUpsert = args;
        return { id: 20 };
      },
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> {
      return run(db);
    },
  };
  return { db, calls };
}

function createService(session: Record<string, unknown> | null) {
  const setup = createDb(session);
  return { service: createAthleteCompletionService({ db: setup.db as never }), calls: setup.calls };
}

function plannedSession(activity: Record<string, unknown> | null = null, overrides: Record<string, unknown> = {}) {
  return {
    id: 11,
    athleteId: 7,
    date: new Date('2026-08-24T00:00:00.000Z'),
    timeLabel: null,
    sport: 'BIKING',
    title: 'Planned workout',
    summary: null,
    athleteNotes: null,
    sportMetricsJson: null,
    rpe: null,
    status: 'planned',
    source: 'athlete',
    adjusted: false,
    plannedBaselineJson: null,
    blocks,
    activity: activity && { metricsSource: 'manual-actual', ...activity },
    ...overrides,
  };
}

test('Block timer completion preserves the scheduled date and stores an estimate without fabricated compliance', async () => {
  const { service, calls } = createService(plannedSession(null, { athleteNotes: 'Controlled effort' }));

  const result = await service.completeSession(7, 11, {});

  assert.equal(result.ok, true);
  assert.equal(calls.activityUpsert && (calls.activityUpsert as any).create.compliancePct, null);
  assert.equal(calls.activityUpsert && (calls.activityUpsert as any).create.metricsSource, 'manual-actual');
  assert.equal((calls.activityUpsert as any).create.recordedWith, 'live');
  assert.equal(typeof (calls.activityUpsert as any).create.segmentsJson, 'string');
  assert.equal(typeof (calls.activityUpsert as any).create.actualSnapshotJson, 'string');
  assert.equal((calls.activityUpsert as any).create.rpe, null);
  assert.equal((calls.sessionUpdate as any).where.id, 11);
  assert.equal((calls.sessionUpdate as any).data.status, 'completed');
  assert.equal((calls.sessionUpdate as any).data.date.toISOString(), '2026-08-24T00:00:00.000Z');
  assert.equal((calls.sessionUpdate as any).data.athleteNotes, 'Controlled effort');
  const baseline = JSON.parse((calls.sessionUpdate as any).data.plannedBaselineJson);
  assert.equal(baseline.title, 'Planned workout');
  assert.equal(baseline.blocks.length, 2);
  assert.equal(baseline.blocks[1].durationSec, 900);
});

test('completion is idempotent and updates the existing outcome instead of duplicating it', async () => {
  const completedAt = new Date('2026-08-21T08:00:00.000Z');
  const { service, calls } = createService(
    plannedSession({
      id: 20,
      completedAt,
      notes: 'Existing note',
      durationSec: 1500,
      tss: 44,
      compliancePct: null,
      zoneDistributionJson: '[]',
      segmentsJson: '[]',
      metricsSource: 'manual-planned',
    }),
  );

  const result = await service.completeSession(7, 11, {});

  assert.equal(result.ok, true);
  assert.equal((result as { completedAt: Date }).completedAt, completedAt);
  assert.equal((calls.activityUpsert as any).update.completedAt, completedAt);
  assert.equal((calls.activityUpsert as any).update.notes, 'Existing note');
  assert.equal(typeof (calls.activityUpsert as any).update.actualSnapshotJson, 'string');
  assert.equal((calls.activityUpsert as any).update.rpe, null);
});

test('Block timer completion enforces ownership', async () => {
  const { service } = createService(plannedSession());
  assert.deepEqual(await service.completeSession(8, 11, {}), {
    ok: false,
    status: 404,
    error: 'Workout not found.',
  });
});

test('Block timer completion preserves an existing measured ride', async () => {
  const completedAt = new Date('2026-08-21T08:00:00.000Z');
  const { service, calls } = createService(plannedSession({
    completedAt,
    notes: 'Existing ride note',
    metricsSource: 'file-import',
  }, { status: 'completed' }));

  assert.deepEqual(await service.completeSession(7, 11, {}), {
    ok: true, sessionId: 11, isDone: true, notes: 'Existing ride note', completedAt,
  });
  assert.equal(calls.activityUpsert, undefined);
  assert.equal(calls.sessionUpdate, undefined);
});
