import test from 'node:test';
import assert from 'node:assert/strict';

import { createAthleteService } from '../lib/athlete-service.ts';
import { homeActivityReadout } from '../lib/home-summary.ts';

// One recorded TSS rule read through every surface that shows load: a legacy import's 0 means
// "unknown", a 0 backed by measured zones is a real zero, and null is no load.
const FIXTURES = {
  legacyZero: { metricsSource: 'file-import', tss: 0, zoneDistributionJson: '{}', rideExecutionJson: null, recordedWith: 'ride', externalSource: null },
  measuredZero: { metricsSource: 'file-import', tss: 0, zoneDistributionJson: '[600,0,0,0,0]', rideExecutionJson: null, recordedWith: 'ride', externalSource: null },
  null: { metricsSource: 'file-import', tss: null, zoneDistributionJson: '[600,0,0,0,0]', rideExecutionJson: null, recordedWith: 'ride', externalSource: null },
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

for (const name of NAMES) {
  test(`Home reads ${name} as ${EXPECTED_RECORDED[name]}`, () => {
    const activity = { id: 1, sessionId: 1, completedAt, durationSec: 3600, ...FIXTURES[name], session: { title: 'Endurance' } };
    const readout = homeActivityReadout(activity);
    assert.equal(readout.loadAvailable, EXPECTED_RECORDED[name] !== null);
    assert.equal(readout.tss, FIXTURES[name].tss);
  });

  test(`Session detail reads ${name} as ${EXPECTED_RECORDED[name]}`, async () => {
    const db = {
      user: { findUnique: async () => ({ id: 7, performanceProfileJson: null }) },
      session: { findUnique: async () => session(name) },
    };
    const detail = await createAthleteService({ db: db as never }).loadSessionDetail(7, 1);
    assert.equal(detail?.session.tss, EXPECTED_RECORDED[name]);
  });
}
