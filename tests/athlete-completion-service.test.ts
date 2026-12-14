import test from 'node:test';
import assert from 'node:assert/strict';
import { createAthleteCompletionService } from '../lib/athlete-completion-service.ts';

const day = '2026-08-24';
const blocks = [
  { id: 1, kind: 'warmup', zone: 1, durationSec: 600 },
  { id: 2, kind: 'work', zone: 4, durationSec: 900, reps: 2, targetType: 'power', targetLow: 240, targetHigh: 260 },
];

function createService(overrides: Record<string, unknown> = {}) {
  const session = {
    id: 11, athleteId: 7, date: null, title: 'Started workout',
    status: 'planned', source: 'athlete-started', updatedAt: new Date(),
    athleteNotes: 'Controlled effort', blocks, activity: null, rideWorkoutLink: null,
    ...overrides,
  };
  const calls = {
    claimed: undefined as { where: { id: number }; data: { date: Date; status: string } } | undefined,
    activity: undefined as Record<string, unknown> | undefined,
  };
  const db = {
    session: {
      async findUnique() { return session; },
      async updateMany(args: NonNullable<typeof calls.claimed>) {
        calls.claimed = args;
        return { count: 1 };
      },
    },
    activity: {
      async create({ data }: { data: Record<string, unknown> }) { calls.activity = data; },
    },
    async $transaction<T>(run: (tx: unknown) => Promise<T>): Promise<T> { return run(db); },
  };
  return { service: createAthleteCompletionService({ db: db as never }), calls };
}

test('Block timer completes a started workout on the local day and saves its estimated result', async () => {
  const { service, calls } = createService();
  assert.deepEqual(await service.completeSession(7, 11, { localDay: day }), { ok: true });
  assert.equal(calls.claimed?.where.id, 11);
  assert.deepEqual(calls.claimed?.data, { date: new Date(`${day}T00:00:00Z`), status: 'completed' });
  assert.equal(calls.activity?.recordedWith, 'live');
  assert.equal(calls.activity?.notes, 'Controlled effort');
  assert.equal(calls.activity?.durationSec, 2400);
  assert.equal(typeof calls.activity?.segmentsJson, 'string');
});

test('Block timer completion enforces ownership', async () => {
  const { service } = createService();
  assert.deepEqual(await service.completeSession(8, 11, { localDay: day }), {
    ok: false, status: 404, error: 'Workout not found.',
  });
});

for (const recording of [{ activity: { id: 20 } }, { rideWorkoutLink: { activityId: 20 } }]) {
  test(`Block timer completion preserves an existing ${Object.keys(recording)[0]}`, async () => {
    const { service, calls } = createService({ status: 'completed', date: new Date(day), ...recording });
    assert.deepEqual(await service.completeSession(7, 11, {}), { ok: true });
    assert.equal(calls.activity, undefined);
    assert.equal(calls.claimed, undefined);
  });
}
