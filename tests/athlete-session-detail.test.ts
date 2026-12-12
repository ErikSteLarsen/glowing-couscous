import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, startOfDay } from 'date-fns';
import { createAthleteService } from '../lib/athlete-service.ts';

function createDetailService(blockOverrides: Record<string, unknown> = {}, performanceProfileJson: string | null = null, sport = 'BIKING') {
  const session = {
    id: 42,
    athleteId: 7,
    date: new Date('2026-09-25T07:00:00.000Z'),
    timeLabel: '07:00',
    title: 'Threshold repeats',
    summary: 'Steady and controlled.',
    sport,
    status: 'planned',
    adjusted: false,
    activity: null,
    blocks: [
      {
        id: 420,
        kind: 'work',
        zone: 4,
        durationSec: 300,
        reps: null,
        targetType: 'power',
        targetMode: 'absolute',
        targetReference: null,
        targetLow: 240,
        targetHigh: 250,
        note: 'Stay smooth.',
        skipped: false,
        sortOrder: 0,
        ...blockOverrides,
      },
    ],
    athlete: { id: 7, name: 'Mara' },
    athleteNotes: '',
  };

  return createAthleteService({
    db: {
      user: {
        async findUnique() {
          return { id: 7, name: 'Mara', performanceProfileJson };
        },
      },
      session: {
        async findUnique() {
          return session;
        },
      },
    } as never,
  });
}

test('session inspector formats watts and relative HR with the athlete profile', async () => {
  const ride = await createDetailService().loadSessionDetail(7, 42);
  assert.equal(ride?.session.blocks[0].targetLabel, '240-250\u00A0W');
  const relative = { targetType: 'hr', targetMode: 'relative', targetReference: 'max-hr', targetLow: 82, targetHigh: 87 };
  const profile = JSON.stringify({ heartRateMaxBpm: 200 });
  const heartRate = await createDetailService(relative, profile).loadSessionDetail(7, 42);
  assert.equal(heartRate?.session.blocks[0].targetLabel, '165-174\u00A0bpm');
  assert.equal(heartRate?.session.blocks[0].targetBasis, '82-87% Olympiatoppen HRmax');
  const missing = await createDetailService(relative).loadSessionDetail(7, 42);
  assert.equal(missing?.session.blocks[0].targetLabel, '82-87% Olympiatoppen HRmax');
});

test('a session in another sport from before the cycling refocus is not shown', async () => {
  assert.equal(await createDetailService({}, null, 'RUNNING').loadSessionDetail(7, 42), null);
  assert.equal(await createDetailService({}, null, 'STRENGTH').loadSessionDetail(7, 42), null);
});

function service(
  activityNotes: string | null = null,
  timeLabel: string | null = '08:00',
  date = new Date('2026-11-10T08:00:00'),
) {
  return createAthleteService({ db: {
    user: { async findUnique() { return { id: 7 }; } },
    session: { async findUnique() { return {
      id: 42, athleteId: 7, date, title: 'Personal repeats', sport: 'BIKING',
      summary: null, status: 'planned', adjusted: false, timeLabel, athleteNotes: 'Bring water',
      athlete: { id: 7, name: 'Mara' },
      activity: activityNotes === null ? null : { notes: activityNotes, tss: 30, durationSec: 1200, metricsSource: 'manual-actual', recordedWith: 'live', externalSource: null },
      blocks: [{ id: 3, kind: 'work', zone: 3, durationSec: 300, reps: 4, targetType: 'power',
        targetMode: 'relative', targetReference: 'ftp', targetLow: 90, targetHigh: 100,
        targetLowDecimal: '90.5', targetHighDecimal: null, note: null, skipped: false, sortOrder: 0 }],
    }; } },
  } as never });
}

test('personal session detail preserves planned notes and uses canonical target labels', async () => {
  const detail = await service().loadSessionDetail(7, 42);
  assert.ok(detail);
  assert.equal(detail.session.notes, 'Bring water');
  assert.equal(detail.session.targetLabel, '90.5-100% FTP');
  assert.equal(detail.session.timeLabel, '08:00');
  assert.equal(detail.session.blocks[0].targetLabel, '90.5-100% FTP');
  assert.equal(detail.session.editor.mode, 'planned');
  assert.equal(detail.session.durationSec, 1200);
});

test('personal session detail preserves a missing scheduled time', async () => {
  const detail = await service(null, null).loadSessionDetail(7, 42);
  assert.ok(detail);
  assert.equal(detail.session.timeLabel, null);
});

test('completed notes take precedence, including an explicitly cleared note', async () => {
  for (const notes of ['Felt smooth', '']) {
    const detail = await service(notes).loadSessionDetail(7, 42);
    assert.ok(detail);
    assert.equal(detail.session.notes, notes);
    assert.equal(detail.session.editor.mode, 'actual');
  }
});

test('session detail does not expose another athlete session', async () => {
  assert.equal(await service().loadSessionDetail(8, 42), null);
});

function completedRideService(activity: Record<string, unknown>) {
  return createAthleteService({
    now: () => new Date('2026-11-20T12:00:00.000Z'),
    db: {
      user: { async findUnique() { return { id: 7, name: 'Mara', performanceProfileJson: JSON.stringify({ cycling: { ftpWatts: 250 } }) }; } },
      session: { async findUnique() { return {
        id: 42, athleteId: 7, date: new Date('2026-11-20T00:00:00.000Z'), timeLabel: null, title: 'Tempo', summary: null, sport: 'BIKING',
        status: 'completed', adjusted: false, athleteNotes: '', athlete: { id: 7, name: 'Mara' },
        blocks: [{ id: 1, kind: 'work', zone: 3, durationSec: 3600, reps: null, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 80, targetHigh: 80, note: '', skipped: false, sortOrder: 0 }],
        activity: {
          id: 71, completedAt: new Date('2026-11-20T10:00:04.000Z'), durationSec: 4, distanceMeters: null, rpe: null, notes: null, compliancePct: null,
          zoneDistributionJson: '[0,0,0,0,0]', segmentsJson: '[]', metricsSource: 'file-import', telemetryJson: null, recordedWith: 'ride', ...activity,
        },
      }; } },
    } as never,
  });
}

test('a completed workout shows only recorded load, never the plan scaled to the ride', async () => {
  const noLoad = await completedRideService({ tss: null }).loadSessionDetail(7, 42);
  assert.equal(noLoad?.session.tss, null);
  assert.equal(noLoad?.session.loadAvailable, false);

  const legacyZero = await completedRideService({ tss: 0 }).loadSessionDetail(7, 42);
  assert.equal(legacyZero?.session.tss, null, 'an import with no samples stores 0 as “no load”');

  const recorded = await completedRideService({ tss: 31, zoneDistributionJson: '[600,0,0,0,0]' }).loadSessionDetail(7, 42);
  assert.equal(recorded?.session.tss, 31);
  assert.equal(recorded?.session.loadAvailable, true);
});
