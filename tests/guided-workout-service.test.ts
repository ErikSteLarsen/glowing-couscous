import assert from 'node:assert/strict';
import test from 'node:test';

import { createGuidedWorkoutService, summarizeGuidedHistory } from '../lib/guided-workout-service.ts';
import type { prisma } from '../lib/prisma.ts';

const now = new Date('2026-09-28T12:00:00.000Z');
const input = { sport: 'RUNNING' as const, durationMinutes: 45 as const, intensity: 'steady' as const, intervals: true };
const db = {
  user: { findUnique: async () => ({ performanceProfileJson: null }) },
  activity: { findMany: async () => [] },
} as unknown as typeof prisma;

test('history uses completed activities and source-aware counts', () => {
  const history = summarizeGuidedHistory([
    { completedAt: new Date('2026-09-27T12:00:00.000Z'), durationSec: 2400, rpe: 8, metricsSource: 'manual-actual', session: { sport: 'RUNNING' } },
    { completedAt: new Date('2026-09-20T12:00:00.000Z'), durationSec: 3600, rpe: null, metricsSource: 'strava-import', session: { sport: 'RUNNING' } },
    { completedAt: new Date('2026-09-18T12:00:00.000Z'), durationSec: 1800, rpe: null, metricsSource: 'file-import', session: { sport: 'BIKING' } },
    { completedAt: new Date('2026-08-01T12:00:00.000Z'), durationSec: 3600, rpe: 10, metricsSource: 'manual-actual', session: { sport: 'RUNNING' } },
  ], 'RUNNING', now);
  assert.deepEqual(history, {
    completedLast7Days: 1, completedLast28Days: 3, sameSportLast28Days: 2,
    sameSportMedianMinutes: 50, recentHighRpeDaysAgo: 1, importedLast28Days: 2,
  });
});

test('a guided workout reads only the signed-in athlete', async () => {
  let selectedUser: number | null = null;
  let selectedAthlete: number | null = null;
  const scopedDb = {
    user: { findUnique: async (args: { where: { id: number } }) => { selectedUser = args.where.id; return { performanceProfileJson: null }; } },
    activity: { findMany: async (args: { where: { athleteId: number } }) => { selectedAthlete = args.where.athleteId; return []; } },
  } as unknown as typeof prisma;
  const service = createGuidedWorkoutService({ db: scopedDb, now: () => now });
  const result = await service.buildForAthlete(42, input);
  assert.equal(selectedUser, 42);
  assert.equal(selectedAthlete, 42);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.draft.id, null);
    assert.equal(result.draft.athleteId, null);
  }
});

test('sparse history keeps a hard guided workout conservative', async () => {
  const service = createGuidedWorkoutService({ db, now: () => now });
  const result = await service.buildForAthlete(42, { ...input, intensity: 'hard' });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.selectedPattern, 'Shorter efforts');
  }
});

test('sparse history caps a hard guided workout at six minutes in zone 4 or above', async () => {
  const service = createGuidedWorkoutService({ db, now: () => now });
  for (const intervals of [true, false]) {
    const result = await service.buildForAthlete(42, { ...input, durationMinutes: 75, intensity: 'hard', intervals });
    assert.equal(result.ok, true);
    if (!result.ok) continue;
    const hardSeconds = result.draft.blocks
      .filter((block) => Number(block.zone) >= 4)
      .reduce((sum, block) => sum + Number(block.durationSec) * Math.max(1, Number(block.reps ?? 1)), 0);
    assert.ok(hardSeconds > 0 && hardSeconds <= 6 * 60, `${intervals ? 'intervals' : 'continuous'}: ${hardSeconds}s in zone 4+`);
  }
});
