import test from 'node:test';
import assert from 'node:assert/strict';

import { createAthleteService } from '../lib/athlete-service.ts';
import { homeActivityReadout, summarizeHomeActivities } from '../lib/home-summary.ts';
import { createSessionComparisonService } from '../lib/session-comparison-service.ts';
import { createTrainingLoadService } from '../lib/training-load-service.ts';

// One recorded TSS rule read through every surface that shows load: a legacy import's 0 means
// "unknown", a 0 backed by measured zones is a real zero, and null is no load.
const FIXTURES = {
  legacyZero: { metricsSource: 'file-import', tss: 0, zoneDistributionJson: '{}', rideExecutionJson: null },
  measuredZero: { metricsSource: 'file-import', tss: 0, zoneDistributionJson: '[600,0,0,0,0]', rideExecutionJson: null },
  null: { metricsSource: 'file-import', tss: null, zoneDistributionJson: '[600,0,0,0,0]', rideExecutionJson: null },
} as const;
type FixtureName = keyof typeof FIXTURES;
const NAMES = Object.keys(FIXTURES) as FixtureName[];

const completedAt = new Date('2026-11-05T08:00:00Z');
const blocks = [{ id: 1, sessionId: 1, sortOrder: 0, kind: 'work', zone: 2, durationSec: 3600, reps: null, skipped: false, note: '', targetType: null, targetMode: null, targetReference: null, targetLow: null, targetHigh: null, targetLowDecimal: null, targetHighDecimal: null }];

function session(name: FixtureName) {
  return {
    id: 1, athleteId: 7, title: 'Endurance', sport: 'BIKING', summary: '', date: new Date('2026-11-05T00:00:00Z'), status: 'completed', source: 'athlete', adjusted: false,
    plannedBaselineJson: null, blocks, athlete: { performanceProfileJson: null },
    activity: { ...FIXTURES[name], completedAt, durationSec: 3600, distanceMeters: null, rpe: null, compliancePct: null, importedSessionStatus: 'planned', sourceTimezoneOffsetMinutes: null, actualSnapshotJson: null },
  };
}

const EXPECTED_RECORDED: Record<FixtureName, number | null> = { legacyZero: null, measuredZero: 0, null: null };
// Training load still sums the stored tss, so a legacy zero counts as 0 there.
const EXPECTED_STORED: Record<FixtureName, number | null> = { legacyZero: 0, measuredZero: 0, null: null };

for (const name of NAMES) {
  test(`Home reads ${name} as ${EXPECTED_RECORDED[name]}`, () => {
    const activity = { id: 1, sessionId: 1, completedAt, durationSec: 3600, ...FIXTURES[name], session: { title: 'Endurance' } };
    const readout = homeActivityReadout(activity);
    assert.equal(readout.loadAvailable, EXPECTED_RECORDED[name] !== null);
    assert.equal(readout.tss, FIXTURES[name].tss);
    assert.deepEqual(summarizeHomeActivities([activity]), {
      count: 1, durationSec: 3600, tss: EXPECTED_RECORDED[name], loadUnavailableCount: EXPECTED_RECORDED[name] === null ? 1 : 0,
    });
  });

  test(`Calendar preview reads ${name} as ${EXPECTED_RECORDED[name]}`, async () => {
    const db = { session: { findUnique: async () => session(name) } };
    const preview = await createAthleteService({ db: db as never }).loadCalendarWorkoutPreview(7, 1);
    assert.equal(preview?.result?.tss, EXPECTED_RECORDED[name]);
    assert.deepEqual(preview?.plan, { durationSec: 3600, tss: 49 });
  });

  test(`Compare reads ${name} as ${EXPECTED_RECORDED[name]}`, async () => {
    const db = { session: { findUnique: async () => session(name) } };
    const result = await createSessionComparisonService({ db: db as never }).loadComparison(7, 1);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.totals.recorded?.tss, EXPECTED_RECORDED[name]);
      assert.deepEqual(result.totals.planned, { durationSec: 3600, tss: 49 });
    }
  });

  test(`training load overview keeps stored ${name} tss`, async () => {
    const db = { session: { findMany: async () => [session(name)] } };
    const overview = await createTrainingLoadService({ db: db as never }).loadOverview(7, { now: new Date('2026-11-09T12:00:00Z'), timeZone: 'UTC' });
    const row = overview.sessions.find((entry) => entry.sessionId === 1);
    assert.equal(row?.actualTss, EXPECTED_STORED[name]);
    assert.equal(row?.plannedTss, 49);
    const day = overview.series.find((point) => point.day === '2026-11-05');
    assert.deepEqual([day?.actualTss, day?.actualLoadKnown], [EXPECTED_STORED[name] ?? 0, EXPECTED_STORED[name] !== null]);
  });
}
