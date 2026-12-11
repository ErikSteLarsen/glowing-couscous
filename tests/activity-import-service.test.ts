import assert from 'node:assert/strict';
import test from 'node:test';
import { createActivityImportService, RIDE_SAVED_SHORTER, validateActivityImport } from '../lib/activity-import-service.ts';
import { DELETABLE_METRICS_SOURCES, TOTALS_ONLY_METRICS_SOURCES } from '../lib/activity-source.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { findOrCreatePlan } from '../lib/athlete-planner-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

const sameDay = new Date('2026-09-25T00:00:00.000Z');
const plannedRun = { id: 27, status: 'planned', sport: 'RUNNING', source: 'athlete', date: sameDay, planId: null };
const validInput = {
  title: 'Morning run',
  sport: 'RUNNING',
  startedAt: '2026-09-25T10:00:00.000Z',
  durationSec: 1800,
  distanceMeters: 5000,
  elevationGainMeters: 45,
  points: [
    { elapsedSec: 0, distanceMeters: 0, heartRateBpm: 120, speedMetersPerSecond: 2.8, elevationMeters: 80 },
    { elapsedSec: 60, distanceMeters: 160, heartRateBpm: 140, speedMetersPerSecond: 2.9, elevationMeters: 82 },
  ],
  plannedSessionId: null,
};
const inboxFetchedAt = new Date('2026-09-26T10:00:00.000Z');

test('validates and canonicalizes activity import data', () => {
  const result = validateActivityImport(validInput);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.startedAt, '2026-09-25T10:00:00.000Z');
  assert.equal(result.value.points.length, 2);
});

test('rejects out-of-order sensor samples and unsafe values', () => {
  const outOfOrder = validateActivityImport({
    ...validInput,
    points: [...validInput.points].reverse(),
  });
  assert.equal(outOfOrder.ok, false);

  const invalidHeartRate = validateActivityImport({
    ...validInput,
    points: [{ elapsedSec: 0, heartRateBpm: 1000 }],
  });
  assert.equal(invalidHeartRate.ok, false);
});

test('requires real start time, a supported sport, and bounded payload sizes', () => {
  assert.equal(validateActivityImport({ ...validInput, startedAt: 'yesterday' }).ok, false);
  assert.equal(validateActivityImport({ ...validInput, sport: 'STRAVA' }).ok, false);
  assert.equal(validateActivityImport({ ...validInput, points: [] }).ok, false);
  assert.equal(validateActivityImport({ ...validInput, durationSec: 0 }).ok, false);
});

test('imports into a selected unfinished session without replacing its planned workout', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({
    db: fakeDatabase(calls, {
      findFirst: async (args) => {
        calls.push({ owner: 'session.findFirst', args: args as Record<string, unknown> });
        return plannedRun;
      },
    }) as never,
  });
  const result = await service.importForUser(7, { ...validInput, plannedSessionId: 27 });

  assert.deepEqual(result, { ok: true, activityId: 71, sessionId: 27, duplicate: false, title: 'Morning run' });
  assert.deepEqual(calls.find((call) => call.owner === 'session.updateMany')?.args, {
    where: { ...plannedRun, athleteId: 7, activity: { is: null }, rideWorkoutLink: { is: null } },
    data: { status: 'completed' },
  });
  const activity = calls.find((call) => call.owner === 'activity.create')?.args as { data: Record<string, unknown> };
  assert.equal(activity.data.sessionId, 27);
  assert.equal(activity.data.athleteId, 7);
  assert.equal(activity.data.metricsSource, 'file-import');
  assert.equal(activity.data.importedSessionStatus, 'planned');
  assert.equal(typeof activity.data.telemetryJson, 'string');
  const lookup = calls.find((call) => call.owner === 'session.findFirst')?.args as { where: Record<string, unknown> };
  assert.deepEqual(lookup.where, {
    id: 27,
    athleteId: 7,
    sport: 'RUNNING',
    OR: [{ date: { not: null } }, { source: 'athlete-started' }],
    status: { not: 'completed' },
    activity: { is: null }, rideWorkoutLink: { is: null },
  });
});

test('creates a new completed session with its activity in one transaction', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls) as never });
  const result = await service.importForUser(7, validInput);

  assert.deepEqual(result, { ok: true, activityId: 71, sessionId: 27, duplicate: false, title: 'Morning run' });
  const created = calls.find((call) => call.owner === 'session.create')?.args as { data: Record<string, unknown> };
  assert.equal(created.data.athleteId, 7);
  assert.equal(created.data.source, 'activity-import');
  assert.equal(created.data.status, 'completed');
  assert.equal((created.data.activity as { create: Record<string, unknown> }).create.metricsSource, 'file-import');
});

const powerProfile = JSON.stringify({ cycling: { ftpWatts: 250 } });
const steadyHour = {
  ...validInput,
  title: 'Indoor ride',
  sport: 'BIKING',
  startedAt: '2026-11-15T23:45:00.000Z',
  finishedAt: '2026-11-16T00:45:00.000Z',
  durationSec: 3600,
  distanceMeters: null,
  elevationGainMeters: null,
  points: Array.from({ length: 360 }, (_, index) => ({ elapsedSec: index * 10, powerWatts: 250 })),
};

function createdActivity(calls: Array<{ owner: string; args: Record<string, unknown> }>) {
  const created = calls.find((call) => call.owner === 'session.create')?.args as { data: { activity: { create: Record<string, unknown> } } };
  return created.data.activity.create;
}

test('saves power-based load for a ride without heart rate (250 W for an hour at 250 W FTP is 100 TSS)', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls, { performanceProfileJson: powerProfile }) as never });
  assert.equal((await service.importForUser(7, steadyHour)).ok, true);
  assert.equal(createdActivity(calls).tss, 100);
});

test('stores unavailable load as null rather than a measured zero', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls) as never });
  assert.equal((await service.importForUser(7, steadyHour)).ok, true);
  assert.equal(createdActivity(calls).tss, null);
});

test('falls back to heart-rate load when there is no FTP', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls, { performanceProfileJson: JSON.stringify({ heartRateMaxBpm: 190 }) }) as never });
  const points = steadyHour.points.map((point) => ({ ...point, heartRateBpm: 150 }));
  assert.equal((await service.importForUser(7, { ...steadyHour, points })).ok, true);
  const tss = createdActivity(calls).tss as number;
  assert.ok(tss > 0 && tss !== 100, `expected a heart-rate estimate, got ${tss}`);
});

test('a ride crossing midnight completes at its finish time, not its start', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls) as never });
  assert.equal((await service.importForUser(7, steadyHour)).ok, true);
  const activity = createdActivity(calls);
  assert.equal((activity.startedAt as Date).toISOString(), '2026-11-15T23:45:00.000Z');
  assert.equal((activity.completedAt as Date).toISOString(), '2026-11-16T00:45:00.000Z');
});

test('imports without a finish time complete at start plus duration, like device-file imports', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls) as never });
  assert.equal((await service.importForUser(7, validInput)).ok, true);
  assert.equal((createdActivity(calls).completedAt as Date).toISOString(), '2026-09-25T10:30:00.000Z');
});

test('rejects a finish time before the start, shorter than the duration, or implausibly late', () => {
  for (const finishedAt of ['2026-11-15T23:00:00.000Z', '2026-11-16T00:30:00.000Z', '2026-11-18T00:00:00.000Z', 'not a date', 42]) {
    assert.equal(validateActivityImport({ ...steadyHour, finishedAt }).ok, false, String(finishedAt));
  }
  assert.equal(validateActivityImport({ ...steadyHour, finishedAt: undefined }).ok, true);
});

test('imports Strava provenance with a locked connection and only approved summary metadata', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls) as never });
  const result = await service.importForUser(7, validInput, {
    sourceProvider: 'STRAVA',
    connectionId: 'connection-1',
    expectedInboxFetchedAt: inboxFetchedAt,
    externalActivityId: '123',
    metadata: {
      sportType: 'TrailRun',
      timezone: 'Europe/Oslo',
      averageHeartrate: 144,
      startLatLng: [59.9, 10.7],
      description: 'private note',
    },
  });

  assert.deepEqual(result, { ok: true, activityId: 71, sessionId: 27, duplicate: false, title: 'Morning run' });
  const created = calls.find((call) => call.owner === 'session.create')?.args as { data: { activity: { create: Record<string, unknown> } } };
  const importedActivity = created.data.activity.create;
  assert.equal(importedActivity.externalSource, 'STRAVA');
  assert.equal(importedActivity.externalActivityId, '123');
  assert.deepEqual(JSON.parse(String(importedActivity.sourceMetadataJson)), {
    sportType: 'TrailRun', timezone: 'Europe/Oslo', averageHeartrate: 144,
  });
});

test('rejects a Strava review whose inbox data changed before import', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({
    db: fakeDatabase(calls, { findInbox: async () => ({ fetchedAt: new Date('2026-09-26T10:00:01.000Z') }) }) as never,
  });
  const result = await service.importForUser(7, validInput, {
    sourceProvider: 'STRAVA',
    connectionId: 'connection-1',
    expectedInboxFetchedAt: inboxFetchedAt,
    externalActivityId: '123',
  });

  assert.deepEqual(result, { ok: false, status: 409, error: 'This Strava activity has changed. Open it again to see the latest version.' });
  assert.equal(calls.some((call) => call.owner === 'session.create'), false);
});

test('a ride saved on a different day than planned moves the workout to the day it was ridden', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const plannedDate = new Date('2026-11-20T00:00:00.000Z');
  const service = createActivityImportService({
    db: fakeDatabase(calls, { findFirst: async () => ({ ...plannedRun, sport: 'BIKING', date: plannedDate, planId: 30 }) }) as never,
  });
  const result = await service.importForUser(7, { ...steadyHour, plannedSessionId: 27, localDay: '2026-11-16' });

  assert.equal(result.ok, true);
  assert.deepEqual(calls.find((call) => call.owner === 'session.updateMany')?.args, {
    where: { ...plannedRun, athleteId: 7, sport: 'BIKING', date: plannedDate, planId: 30, activity: { is: null }, rideWorkoutLink: { is: null } },
    data: { status: 'completed', date: new Date('2026-11-16T00:00:00.000Z'), planId: 404 },
  });
  const plan = calls.find((call) => call.owner === 'plan.upsert')?.args as { where: { athleteId_startDate_endDate: { athleteId: number } } };
  assert.equal(plan.where.athleteId_startDate_endDate.athleteId, 7);
  assert.equal((calls.find((call) => call.owner === 'activity.create')?.args as { data: Record<string, unknown> }).data.importedSessionDate, plannedDate);
});

test('a ride saved on its planned day keeps the workout where it is', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const plannedDate = new Date('2026-11-16T00:00:00.000Z');
  const service = createActivityImportService({
    db: fakeDatabase(calls, { findFirst: async () => ({ id: 27, status: 'planned', sport: 'BIKING', date: plannedDate }) }) as never,
  });
  await service.importForUser(7, { ...steadyHour, plannedSessionId: 27, localDay: '2026-11-16' });

  assert.deepEqual((calls.find((call) => call.owner === 'session.updateMany')?.args as { data: unknown }).data, { status: 'completed' });
  assert.equal(calls.some((call) => call.owner === 'plan.upsert'), false);
  assert.equal((calls.find((call) => call.owner === 'activity.create')?.args as { data: Record<string, unknown> }).data.importedSessionDate, null);
});

test('an import matched to another day moves to its start day in the athlete’s time zone', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const plannedDate = new Date('2026-11-15T00:00:00.000Z');
  const service = createActivityImportService({
    db: fakeDatabase(calls, { findFirst: async () => ({ id: 27, status: 'planned', sport: 'BIKING', date: plannedDate }) }) as never,
  });
  // 23:45 UTC on the 15th is already the 16th in Oslo.
  await service.importForUser(7, { ...steadyHour, plannedSessionId: 27 }, { timeZone: 'Europe/Oslo' });
  assert.deepEqual((calls.find((call) => call.owner === 'session.updateMany')?.args as { data: unknown }).data, { status: 'completed', date: new Date('2026-11-16T00:00:00.000Z'), planId: 404 });

  const unzoned: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const withoutZone = createActivityImportService({
    db: fakeDatabase(unzoned, { findFirst: async () => ({ id: 27, status: 'planned', sport: 'BIKING', date: plannedDate }) }) as never,
  });
  await withoutZone.importForUser(7, { ...steadyHour, plannedSessionId: 27 });
  assert.deepEqual((unzoned.find((call) => call.owner === 'session.updateMany')?.args as { data: unknown }).data, { status: 'completed' });
});

test('refuses a planned-session match that changed before import', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({
    db: fakeDatabase(calls, { findFirst: async () => null }) as never,
  });
  const result = await service.importForUser(7, { ...validInput, plannedSessionId: 27 });

  assert.deepEqual(result, { ok: false, status: 409, error: 'That planned workout is no longer available for this sport.' });
  assert.equal(calls.some((call) => call.owner === 'activity.create'), false);
});

test('confirms the existing ride when a concurrent save completes its session', async () => {
  let saved = false;
  const db = fakeDatabase([], {
    findFirst: async () => {
      saved = true;
      return null;
    },
    findActivityFirst: async () => saved ? { id: 71, sessionId: 27 } : null,
  });
  const service = createActivityImportService({ db: db as never });
  const result = await service.importForUser(7, { ...validInput, sport: 'BIKING', plannedSessionId: 27 });
  assert.deepEqual(result, { ok: true, activityId: 71, sessionId: 27, duplicate: true });
});

test('lists imported history and match candidates only for the signed-in owner and scheduled sessions', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls);
  db.activity.findMany = async (args: unknown) => { calls.push({ owner: 'activity.findMany', args: args as Record<string, unknown> }); return []; };
  db.session.findMany = async (args: unknown) => { calls.push({ owner: 'session.findMany', args: args as Record<string, unknown> }); return []; };
  const service = createActivityImportService({ db: db as never });

  await service.listForUser(7);

  const activityQuery = calls.find((call) => call.owner === 'activity.findMany')?.args as { where: Record<string, unknown>; select: Record<string, unknown> };
  assert.deepEqual(activityQuery.where, { athleteId: 7, metricsSource: { in: ['file-import', 'strava-import'] } });
  const activitySelect = activityQuery.select as Record<string, unknown>;
  assert.equal(activitySelect.sourceMetadataJson, true);
  const sessionQuery = calls.find((call) => call.owner === 'session.findMany')?.args as { where: Record<string, unknown> };
  assert.deepEqual(sessionQuery.where, {
    athleteId: 7,
    date: { not: null },
    status: { not: 'completed' },
    activity: { is: null }, rideWorkoutLink: { is: null },
  });
});

test('import history labels each activity the way My activities does', async () => {
  const db = fakeDatabase([]);
  const row = (id: number, metricsSource: string, recordedWith: string | null, externalSource: string | null) => ({
    id, sessionId: id, importedSessionStatus: null, importTitle: `Activity ${id}`, completedAt: new Date('2026-09-25T10:00:00.000Z'),
    durationSec: 600, distanceMeters: null, elevationGainMeters: null, metricsSource, recordedWith, externalSource, sourceMetadataJson: null,
    session: { id, title: `Activity ${id}`, sport: 'BIKING', date: null, source: 'activity-import' },
  });
  db.activity.findMany = async (): Promise<never[]> => [row(1, 'file-import', 'ride', null), row(2, 'file-import', null, null), row(3, 'strava-import', null, 'STRAVA')] as never[];
  const { activities } = await createActivityImportService({ db: db as never }).listForUser(7);
  assert.deepEqual(activities.map((activity) => activity.sourceLabel), ['Recorded with Ride', 'Activity file', 'From Strava']);
});

test('removes imported measurements and restores a matched session to its prior state', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls, {
    findActivityFirst: async (args) => {
      calls.push({ owner: 'activity.findFirst', args: args as Record<string, unknown> });
      return {
        id: 71,
        sessionId: 27,
        importedSessionStatus: 'adjusted',
        session: { id: 27, athleteId: 7, source: 'planner' },
      };
    },
  });
  const service = createActivityImportService({ db: db as never });

  const result = await service.deleteActivityForUser(7, 71);

  assert.deepEqual(result, { ok: true, deletedSession: false });
  assert.deepEqual(calls.find((call) => call.owner === 'activity.findFirst')?.args, {
    where: { id: 71, athleteId: 7, metricsSource: { in: [...DELETABLE_METRICS_SOURCES] } },
    select: {
      id: true, sessionId: true, importedSessionStatus: true, importedSessionDate: true,
      importedSessionPlanId: true, session: { select: { athleteId: true, source: true } },
      workoutLinks: {
        where: { session: { athleteId: 7 } },
        select: { sessionId: true, previousStatus: true, previousDate: true, previousPlanId: true },
      },
    },
  });
  assert.deepEqual(calls.find((call) => call.owner === 'activity.delete')?.args, { where: { id: 71 } });
  assert.deepEqual(calls.find((call) => call.owner === 'session.update')?.args, {
    where: { id: 27 },
    data: { status: 'adjusted' },
  });
});

test('removing an import that moved its workout puts the workout back on its planned day', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const plannedDate = new Date('2026-11-20T00:00:00.000Z');
  const db = fakeDatabase(calls, {
    findActivityFirst: async () => ({
      id: 71,
      sessionId: 27,
      importedSessionStatus: 'planned',
      importedSessionDate: plannedDate,
      session: { id: 27, athleteId: 7, source: 'planner' },
    }),
  });
  const service = createActivityImportService({ db: db as never });

  assert.deepEqual(await service.deleteActivityForUser(7, 71), { ok: true, deletedSession: false });
  assert.deepEqual(calls.find((call) => call.owner === 'session.update')?.args, {
    where: { id: 27 },
    data: { status: 'planned', date: plannedDate, planId: 404 },
  });
});

test('removes a standalone imported session when its activity is deleted', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls, {
    findActivityFirst: async () => ({
      id: 71,
      sessionId: 27,
      importedSessionStatus: null,
      session: { id: 27, athleteId: 7, source: 'activity-import' },
    }),
  });
  const service = createActivityImportService({ db: db as never });

  const result = await service.deleteActivityForUser(7, 71);

  assert.deepEqual(result, { ok: true, deletedSession: true });
  assert.deepEqual(calls.find((call) => call.owner === 'session.delete')?.args, { where: { id: 27 } });
  assert.equal(calls.some((call) => call.owner === 'activity.delete'), false);
});

test('restores a re-imported standalone session when the activity was matched to it', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls, {
    findActivityFirst: async () => ({
      id: 71,
      sessionId: 27,
      importedSessionStatus: 'planned',
      session: { id: 27, athleteId: 7, source: 'activity-import' },
    }),
  });
  const service = createActivityImportService({ db: db as never });

  const result = await service.deleteActivityForUser(7, 71);

  assert.deepEqual(result, { ok: true, deletedSession: false });
  assert.deepEqual(calls.find((call) => call.owner === 'session.update')?.args, {
    where: { id: 27 },
    data: { status: 'planned' },
  });
  assert.equal(calls.some((call) => call.owner === 'session.delete'), false);
});

test('does not delete an import if its linked session belongs to a different user', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls, {
    findActivityFirst: async () => ({
      id: 71,
      sessionId: 27,
      importedSessionStatus: null,
      session: { id: 27, athleteId: 99, source: 'activity-import' },
    }),
  });
  const service = createActivityImportService({ db: db as never });

  const result = await service.deleteActivityForUser(7, 71);

  assert.deepEqual(result, { ok: false, status: 404, error: 'Activity not found.' });
  assert.equal(calls.some((call) => call.owner === 'session.delete'), false);
});

test('deletes a hand-logged activity on its own with its calendar entry', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls, {
    findActivityFirst: async () => ({ id: 71, sessionId: 27, importedSessionStatus: null, session: { id: 27, athleteId: 7, source: 'athlete-manual' } }),
  });
  const result = await createActivityImportService({ db: db as never }).deleteActivityForUser(7, 71);
  assert.deepEqual(result, { ok: true, deletedSession: true });
  assert.deepEqual(calls.find((call) => call.owner === 'session.delete')?.args, { where: { id: 27 } });
});

test('deleting a hand-logged activity matched to a plan restores the planned workout', async () => {
  for (const [importedSessionStatus, status] of [['adjusted', 'adjusted'], [null, 'planned']] as const) {
    const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
    const db = fakeDatabase(calls, {
      findActivityFirst: async () => ({ id: 71, sessionId: 27, importedSessionStatus, session: { id: 27, athleteId: 7, source: 'athlete' } }),
    });
    const result = await createActivityImportService({ db: db as never }).deleteActivityForUser(7, 71);
    assert.deepEqual(result, { ok: true, deletedSession: false });
    assert.deepEqual(calls.find((call) => call.owner === 'activity.delete')?.args, { where: { id: 71 } });
    assert.deepEqual(calls.find((call) => call.owner === 'session.update')?.args, { where: { id: 27 }, data: { status } });
    assert.equal(calls.some((call) => call.owner === 'session.delete'), false);
  }
});

test('another athlete cannot delete an activity', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const db = fakeDatabase(calls, { findActivityFirst: async (args) => {
    calls.push({ owner: 'activity.findFirst', args: args as Record<string, unknown> });
    return null;
  } });
  const result = await createActivityImportService({ db: db as never }).deleteActivityForUser(8, 71);
  assert.deepEqual(result, { ok: false, status: 404, error: 'Activity not found.' });
  assert.equal((calls[0].args as { where: { athleteId: number } }).where.athleteId, 8);
  assert.equal(calls.some((call) => call.owner === 'session.delete' || call.owner === 'activity.delete'), false);
});

function fakeDatabase(
  calls: Array<{ owner: string; args: Record<string, unknown> }>,
  overrides: {
    findFirst?: (args: unknown) => Promise<{ id: number; status: string; sport: string } | null>;
    findActivityFirst?: (args: unknown) => Promise<Record<string, unknown> | null>;
    findInbox?: (args: unknown) => Promise<{ fetchedAt: Date } | null>;
    performanceProfileJson?: string | null;
  } = {},
) {
  const session = {
    findMany: async (_args: unknown) => [],
    findFirst: overrides.findFirst
      ? async (args: unknown) => {
        const session = await overrides.findFirst?.(args);
        return session ? { ...plannedRun, ...session } : null;
      }
      : async () => plannedRun,
    update: async (args: unknown) => { calls.push({ owner: 'session.update', args: args as Record<string, unknown> }); return {}; },
    updateMany: async (args: unknown) => { calls.push({ owner: 'session.updateMany', args: args as Record<string, unknown> }); return { count: 1 }; },
    delete: async (args: unknown) => { calls.push({ owner: 'session.delete', args: args as Record<string, unknown> }); return {}; },
    create: async (args: unknown) => { calls.push({ owner: 'session.create', args: args as Record<string, unknown> }); return { id: 27, activity: { id: 71 } }; },
  };
  const activity = {
    findMany: async (_args: unknown) => [],
    findFirst: overrides.findActivityFirst ?? (async () => null),
    create: async (args: unknown) => { calls.push({ owner: 'activity.create', args: args as Record<string, unknown> }); return { id: 71 }; },
    delete: async (args: unknown) => { calls.push({ owner: 'activity.delete', args: args as Record<string, unknown> }); return {}; },
  };
  const plan = {
    upsert: async (args: unknown) => { calls.push({ owner: 'plan.upsert', args: args as Record<string, unknown> }); return { id: 404 }; },
  };
  return {
    user: { findUnique: async () => ({ performanceProfileJson: overrides.performanceProfileJson ?? null }) },
    session,
    activity,
    $transaction: async <T>(operation: (transaction: { session: typeof session; activity: typeof activity; plan: typeof plan; stravaInboxActivity: { findUnique: (args: unknown) => Promise<{ fetchedAt: Date } | null> }; $queryRaw: () => Promise<Array<{ id: string }>> }) => Promise<T>) => operation({
      session,
      activity,
      plan,
      stravaInboxActivity: { findUnique: async (args: unknown) => {
        calls.push({ owner: 'stravaInboxActivity.findUnique', args: args as Record<string, unknown> });
        return overrides.findInbox ? overrides.findInbox(args) : { fetchedAt: inboxFetchedAt };
      } },
      $queryRaw: async () => [{ id: 'connection-1' }],
    }),
  };
}

function fingerprintedDatabase(calls: Array<{ owner: string; args: Record<string, unknown> }>, saved: Map<string, { id: number; sessionId: number }>) {
  const db = fakeDatabase(calls, {
    performanceProfileJson: powerProfile,
    findActivityFirst: async (args) => saved.get((args as { where: { importFingerprint: string } }).where.importFingerprint) ?? null,
  });
  const create = db.session.create;
  db.session.create = async (args: unknown) => {
    const fingerprint = (args as { data: { activity: { create: { importFingerprint: string } } } }).data.activity.create.importFingerprint;
    if (saved.has(fingerprint)) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    saved.set(fingerprint, { id: 71, sessionId: 27 });
    return create(args);
  };
  return db;
}

test('saving an orphaned ride twice creates one standalone activity with power load and its finish time', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const service = createActivityImportService({ db: fingerprintedDatabase(calls, new Map()) as never });
  const [first, second] = await Promise.all([service.importForUser(7, steadyHour), service.importForUser(7, steadyHour)]);
  const retry = await service.importForUser(7, steadyHour);
  assert.deepEqual([first, second, retry].map((result) => result.ok && [result.activityId, result.sessionId]), [[71, 27], [71, 27], [71, 27]]);
  assert.deepEqual([first, second, retry].filter((result) => result.ok && !result.duplicate).length, 1);
  assert.equal(calls.filter((call) => call.owner === 'session.create').length, 1);
  const activity = createdActivity(calls);
  assert.equal(activity.tss, 100);
  assert.equal((activity.completedAt as Date).toISOString(), '2026-11-16T00:45:00.000Z');
});

test('a standalone save of a ride already saved to its planned session returns that activity', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const saved = new Map<string, { id: number; sessionId: number }>();
  const planned = createActivityImportService({ db: fakeDatabase(calls, { findFirst: async () => ({ id: 55, status: 'planned', sport: 'BIKING' }) }) as never });
  assert.equal((await planned.importForUser(7, { ...steadyHour, plannedSessionId: 55 })).ok, true);
  const fingerprint = (calls.find((call) => call.owner === 'activity.create')?.args as { data: { importFingerprint: string } }).data.importFingerprint;
  saved.set(fingerprint, { id: 90, sessionId: 55 });
  const service = createActivityImportService({ db: fingerprintedDatabase(calls, saved) as never });
  assert.deepEqual(await service.importForUser(7, steadyHour), { ok: true, activityId: 90, sessionId: 55, duplicate: true });
});

test('every checkpoint of one Ride recording saves as one activity, and a longer copy is kept for the rider', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const saved = new Map<string, { id: number; sessionId: number; durationSec: number }>();
  const db = fingerprintedDatabase(calls, saved);
  const create = db.session.create;
  db.session.create = async (args: unknown) => {
    const result = await create(args);
    const { importFingerprint, durationSec } = (args as { data: { activity: { create: { importFingerprint: string; durationSec: number } } } }).data.activity.create;
    saved.set(importFingerprint, { id: 71, sessionId: 27, durationSec });
    return result;
  };
  const service = createActivityImportService({ db: db as never });
  const ride = { ...steadyHour, recorder: 'ride' as const };
  const firstMinutes = { ...ride, finishedAt: undefined, durationSec: 1800, points: ride.points.slice(0, 180) };
  assert.deepEqual(await service.importForUser(7, ride), { ok: true, activityId: 71, sessionId: 27, duplicate: false, title: 'Indoor ride' });
  assert.deepEqual(await service.importForUser(7, firstMinutes), { ok: true, activityId: 71, sessionId: 27, duplicate: true });
  assert.equal(calls.filter((call) => call.owner === 'session.create').length, 1);

  saved.clear();
  assert.equal((await service.importForUser(7, firstMinutes)).ok, true);
  assert.deepEqual(await service.importForUser(7, ride), { ok: false, status: 409, error: RIDE_SAVED_SHORTER });
  assert.deepEqual(await service.importForUser(7, steadyHour), { ok: true, activityId: 71, sessionId: 27, duplicate: false, title: 'Indoor ride' });
});

test('a Ride copy of an activity saved under the older sample fingerprint returns that activity instead of a second one', async () => {
  const calls: Array<{ owner: string; args: Record<string, unknown> }> = [];
  const lookups: Array<Record<string, unknown>> = [];
  const service = createActivityImportService({ db: fakeDatabase(calls, {
    performanceProfileJson: powerProfile,
    findActivityFirst: async (args) => {
      const { where } = args as { where: Record<string, unknown> };
      lookups.push(where);
      return where.startedAt instanceof Date && where.startedAt.toISOString() === steadyHour.startedAt
        ? { id: 90, sessionId: 55, durationSec: 3600 } : null;
    },
  }) as never });
  assert.deepEqual(await service.importForUser(7, { ...steadyHour, recorder: 'ride' }), { ok: true, activityId: 90, sessionId: 55, duplicate: true });
  assert.deepEqual(await service.importForUser(7, { ...steadyHour, recorder: 'ride', durationSec: 3700, finishedAt: undefined }), { ok: false, status: 409, error: RIDE_SAVED_SHORTER });
  assert.equal(calls.filter((call) => call.owner === 'session.create').length, 0);
  assert.deepEqual(lookups[1], { athleteId: 7, startedAt: new Date(steadyHour.startedAt), metricsSource: 'file-import', externalSource: null, importFingerprint: { not: null } });

  lookups.length = 0;
  await service.importForUser(7, steadyHour);
  assert.equal(lookups.some((where) => 'startedAt' in where), false);
});

test('deleting a moved import restores its exact original plan or finds an owned weekly fallback', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const owner = await db.user.create({ data: { email: 'move-import@example.test' } });
    const other = await db.user.create({ data: { email: 'move-import-other@example.test' } });
    const originalPlan = await db.plan.create({ data: {
      athleteId: owner.id, name: 'Original training plan',
      startDate: new Date('2026-11-01T00:00:00Z'), endDate: new Date('2026-11-30T00:00:00Z'),
    } });
    const foreignPlan = await findOrCreatePlan(db, other.id, '2026-11-13');
    const weeklyFallback = await findOrCreatePlan(db, owner.id, '2026-11-13');
    const date = new Date('2026-11-13T07:30:00Z');
    const workout = await db.session.create({ data: {
      athleteId: owner.id, planId: originalPlan.id, title: 'Planned ride', source: 'athlete',
      sport: 'BIKING', status: 'adjusted', date,
    } });
    const service = createActivityImportService({ db: db as never });
    const input = { ...steadyHour, plannedSessionId: workout.id, localDay: '2026-11-16' };

    const imported = await service.importForUser(owner.id, input);
    assert.ok(imported.ok);
    const moved = await db.session.findUniqueOrThrow({ where: { id: workout.id }, include: { plan: true } });
    assert.equal(moved.date?.toISOString(), '2026-11-16T07:30:00.000Z');
    assert.equal(moved.plan?.athleteId, owner.id);
    assert.equal(moved.plan?.startDate.getDate(), 16);
    assert.deepEqual(await service.deleteActivityForUser(owner.id, imported.activityId), { ok: true, deletedSession: false });
    const restored = await db.session.findUniqueOrThrow({ where: { id: workout.id } });
    assert.deepEqual(restored.date, date);
    assert.equal(restored.status, 'adjusted');
    assert.equal(restored.planId, originalPlan.id);

    for (const missingOrForeignId of [originalPlan.id, foreignPlan.id]) {
      const next = await service.importForUser(owner.id, input);
      assert.ok(next.ok);
      if (missingOrForeignId === originalPlan.id) {
        await db.plan.delete({ where: { id: originalPlan.id } });
      } else {
        await db.activity.update({ where: { id: next.activityId }, data: { importedSessionPlanId: foreignPlan.id } });
      }
      assert.deepEqual(await service.deleteActivityForUser(owner.id, next.activityId), { ok: true, deletedSession: false });
      const restoredWithFallback = await db.session.findUniqueOrThrow({ where: { id: workout.id } });
      assert.deepEqual(restoredWithFallback.date, date);
      assert.equal(restoredWithFallback.planId, weeklyFallback.id);
    }
  });
});

test('old standalone totals-only imports can be deleted from session detail', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const { id: athleteId } = await db.user.create({ data: { email: 'totals-delete@example.test' } });
    const imports = createActivityImportService({ db: db as never });
    const athletes = createAthleteService({ db });
    for (const metricsSource of TOTALS_ONLY_METRICS_SOURCES) {
      const holder = await db.session.create({
        data: {
          athleteId, title: 'Imported run', source: `athlete-${metricsSource}`, sport: 'RUNNING', status: 'completed', date: sameDay,
          activity: { create: { athleteId, completedAt: sameDay, durationSec: 1200, metricsSource, zoneDistributionJson: '{}', segmentsJson: '[]' } },
        },
        include: { activity: true },
      });
      assert.ok(holder.activity);
      const detail = await athletes.loadSessionDetail(athleteId, holder.id);
      assert.deepEqual(detail?.session.deletableActivity, { id: holder.activity.id, restoresPlan: false });
      assert.deepEqual(await imports.deleteActivityForUser(athleteId, holder.activity.id), { ok: true, deletedSession: true });
      assert.equal(await db.session.count({ where: { id: holder.id } }), 0);
      assert.equal(await db.activity.count({ where: { id: holder.activity.id } }), 0);
    }
  });
});

test('a file import refuses a Calendar match changed after the availability check', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const { id: athleteId } = await db.user.create({ data: { email: 'file-match-race@example.test' } });
    const other = await db.user.create({ data: { email: 'file-match-other@example.test' } });
    const edits = [{ date: new Date('2026-09-26T00:00:00Z') }, { sport: 'BIKING' }, { athleteId: other.id }, { status: 'adjusted' }];
    for (const edit of edits) {
      const planned = await db.session.create({ data: {
        athleteId, date: sameDay, title: 'Planned run', source: 'athlete', sport: 'RUNNING',
      } });
      let newest;
      const concurrentDb = db.$extends({
        query: { session: { async findFirst({ args, query }) {
          const result = await query(args);
          if (args.where?.id === planned.id) newest = await db.session.update({ where: { id: planned.id }, data: edit });
          return result;
        } } },
      });
      const service = createActivityImportService({ db: concurrentDb as never });
      const localDay = 'athleteId' in edit ? '2026-09-28' : '2026-09-25';
      const result = await service.importForUser(athleteId, { ...validInput, plannedSessionId: planned.id, localDay });
      assert.deepEqual(result, { ok: false, status: 409, error: 'That planned workout changed. Reload and choose the workout again.' });
      assert.equal(await db.activity.count({ where: { sessionId: planned.id } }), 0);
      assert.equal(await db.plan.count({ where: { athleteId } }), 0);
      assert.deepEqual(await db.session.findUniqueOrThrow({ where: { id: planned.id } }), newest);
    }
  });
});
