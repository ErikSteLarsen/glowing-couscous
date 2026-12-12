import test from 'node:test';
import assert from 'node:assert/strict';
import { homeActivityReadout, type HomeActivity } from '../lib/home-summary.ts';
import { createAthleteService } from '../lib/athlete-service.ts';

function outcome(overrides: Partial<HomeActivity> = {}): HomeActivity {
  return { id: 1, sessionId: 11, completedAt: new Date('2026-09-30T12:00:00Z'), durationSec: 2700, tss: 35, metricsSource: 'manual-actual', session: { title: 'Run' }, ...overrides };
}

test('recent activity readouts keep imported titles, sources and identity', () => {
  assert.equal(homeActivityReadout(outcome({ id: 3, tss: 0, metricsSource: 'strava-import' })).loadAvailable, false);
  const imported = homeActivityReadout(outcome({ importTitle: 'Recorded morning run', metricsSource: 'strava-import' }));
  assert.equal(imported.title, 'Recorded morning run');
  assert.equal(imported.sourceLabel, 'Strava');
  assert.equal(imported.sessionId, 11);
});

test('Home does not query outcomes for an absent account', async () => {
  const service = createAthleteService({ db: { user: { async findUnique() { return null; } }, activity: { async findMany() { assert.fail('unexpected outcome read'); } } } as never });
  assert.equal(await service.loadHomeDashboard(123), null);
});
