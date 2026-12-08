import assert from 'node:assert/strict';
import test from 'node:test';
import type { Prisma } from '../lib/generated/prisma/client.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const day = new Date('2026-12-07T00:00:00.000Z');
const startedAt = new Date('2026-12-07T06:30:00.000Z');
const completedAt = new Date('2026-12-07T07:30:00.000Z');
const updatedAt = new Date('2026-12-07T07:45:00.000Z');
const segmentsJson = JSON.stringify([{ key: 'stored', zone: 2, durationSec: 600, label: 'Endurance', color: '', tint: '' }]);
const telemetryJson = JSON.stringify({ version: 1, points: [{ elapsedSec: 0, heartRateBpm: 120 }] });
const block = { kind: 'work', zone: 3, durationSec: 600, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 80, targetHigh: 90, sortOrder: 0 };

type ActivityData = Partial<Prisma.ActivityUncheckedCreateWithoutSessionInput>;
type Case = { title: string; source: string; date?: null; activity?: ActivityData };

const cases: Case[] = [
  { title: 'planned', source: 'athlete' },
  { title: 'unsaved-started', source: 'athlete-started', date: null },
  // Summary importers kept totals only, and older file imports stored 0 for a missing load.
  { title: 'legacy-totals', source: 'athlete-tcx-import', activity: { metricsSource: 'tcx-import', distanceMeters: 21000 } },
  { title: 'legacy-zero-load', source: 'activity-import', activity: { metricsSource: 'file-import', tss: 0, zoneDistributionJson: '[600,0,0,0,0]', segmentsJson } },
  { title: 'restores-entry', source: 'activity-import', activity: { metricsSource: 'fit-import', importedSessionStatus: 'planned' } },
  { title: 'manual', source: 'athlete', activity: { metricsSource: 'manual-paired', importedSessionStatus: 'planned', notes: '', rpe: 7, tss: 45, compliancePct: 92 } },
  {
    title: 'file', source: 'athlete', activity: {
      metricsSource: 'file-import', importedSessionStatus: 'planned', startedAt, sourceTimezoneOffsetMinutes: 60,
      distanceMeters: 18500.5, tss: 55, compliancePct: 88, segmentsJson, telemetryJson, importFingerprint: 'file-fingerprint',
    },
  },
  {
    title: 'strava', source: 'activity-import', activity: {
      metricsSource: 'strava-import', externalSource: 'STRAVA', externalActivityId: '123', sourceMetadataJson: '{"deviceName":"Head unit"}',
      startedAt, distanceMeters: 30200, tss: 61, notes: 'Windy', segmentsJson, telemetryJson,
    },
  },
  { title: 'ride', source: 'athlete', activity: { metricsSource: 'file-import', recordedWith: 'ride', importedSessionStatus: 'planned', startedAt, tss: 40, compliancePct: 100, telemetryJson } },
];

function rideExecutionJson(sessionId: number) {
  const step = { id: 'effort', kind: 'work', zone: 3, plannedDurationSec: 600, startWatts: 200, endWatts: 200 };
  return JSON.stringify({ segments: [{
    kind: 'workout', sessionId, title: 'ride', planSignature: 'signature', prescribed: [{ id: 'effort', durationSec: 600 }],
    startSec: 0, endSec: 600, blocks: [{ startSec: 0, endSec: 600, step }],
  }] });
}

test('session detail is the same as with the whole activity row, only for its owner', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { name: 'Rider', email: 'detail@example.test', performanceProfileJson: JSON.stringify({ cycling: { ftpWatts: 250 } }) } });
    const stranger = await db.user.create({ data: { name: 'Stranger', email: 'stranger@example.test' } });
    const ids: Record<string, number> = {};
    for (const { title, source, date = day, activity } of cases) {
      const session = await db.session.create({ data: {
        athleteId: athlete.id, title, source, date, sport: 'BIKING', status: activity ? 'completed' : 'planned',
        athleteNotes: 'Bring water', blocks: { create: [block] },
      } });
      ids[title] = session.id;
      if (!activity) continue;
      await db.activity.create({ data: {
        sessionId: session.id, athleteId: athlete.id, completedAt, updatedAt, durationSec: 600,
        zoneDistributionJson: '[0,0,0,0,0]', segmentsJson: '[]',
        ...(title === 'ride' ? { rideExecutionJson: rideExecutionJson(session.id) } : {}),
        ...activity,
      } });
    }

    const now = () => new Date('2026-12-07T12:00:00.000Z');
    const service = createAthleteService({ db, now });
    const wholeRow = createAthleteService({ now, db: {
      user: db.user,
      session: { findUnique: (args: Prisma.SessionFindUniqueArgs) => db.session.findUnique({ ...args, include: { ...args.include, activity: true } }) },
    } as never });
    const options = { timeZone: 'UTC', includeUnsaved: true };

    const outcomes: Record<string, unknown> = {};
    for (const [title, id] of Object.entries(ids)) {
      const detail = await service.loadSessionDetail(athlete.id, id, options);
      assert.ok(detail, title);
      assert.deepStrictEqual(detail, await wholeRow.loadSessionDetail(athlete.id, id, options), title);
      assert.equal(await service.loadSessionDetail(stranger.id, id, options), null, `${title} for another account`);
      const { session } = detail;
      outcomes[title] = {
        status: session.status,
        tss: session.tss,
        duration: session.activityDurationSec,
        notes: session.notes,
        compare: session.canCompare,
        restoresPlan: session.deletableActivity?.restoresPlan ?? null,
        imported: session.importedActivityId !== null,
        segment: session.segments[0]?.key ?? null,
        work: session.rideStructure?.work ?? null,
      };
    }
    assert.equal(await service.loadSessionDetail(athlete.id, ids['unsaved-started'], { timeZone: 'UTC' }), null);

    const done = { status: 'completed', duration: 600, notes: 'Bring water', compare: true, restoresPlan: true, imported: true, segment: 'stored', work: null };
    const open = { status: 'planned', tss: 12, duration: null, notes: 'Bring water', compare: true, restoresPlan: null, imported: false, segment: 'work-0', work: null };
    assert.deepStrictEqual(outcomes, {
      planned: open,
      'unsaved-started': open,
      'legacy-totals': { ...done, tss: null, compare: false, restoresPlan: false, imported: false, segment: null },
      'legacy-zero-load': { ...done, tss: 0, restoresPlan: false },
      'restores-entry': { ...done, tss: null, compare: false, imported: false, segment: null },
      manual: { ...done, tss: 45, notes: '', compare: false, imported: false, segment: null },
      file: { ...done, tss: 55 },
      strava: { ...done, tss: 61, notes: 'Windy', restoresPlan: false },
      ride: { ...done, tss: 40, segment: null, work: '10m' },
    });
  });
});
