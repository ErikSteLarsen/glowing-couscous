import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { buildActivityTcx } from '../lib/tcx-writer.ts';
import {
  buildStravaPostDraft,
  createStravaUploadClient,
  duplicateActivityId,
  hasStravaWriteScope,
  safeStravaReturnPath,
  statsFromPoints,
  STRAVA_REQUESTED_SCOPES,
  validateStravaPostText,
} from '../lib/strava-post.ts';
import type { ActivitySeriesPoint } from '../lib/activity-series.ts';

const startedAt = new Date('2026-11-20T17:30:00.000Z');

function ridePoints(durationSec: number): ActivitySeriesPoint[] {
  return Array.from({ length: durationSec + 1 }, (_, second) => ({
    elapsedSec: second,
    powerWatts: second < 600 ? 160 : 260,
    heartRateBpm: 120 + Math.round(second / 30),
    cadenceRpm: 90,
    speedMetersPerSecond: 9.5,
    distanceMeters: second * 9.5,
  }));
}

test('TCX export preserves laps and recorded measurements', () => {
  const points = ridePoints(1200);
  const xml = buildActivityTcx({
    sport: 'BIKING',
    title: 'VO2 max <4 × 4>',
    startedAt,
    durationSec: 1200,
    distanceMeters: 11400,
    points,
    laps: [
      { startSec: 0, endSec: 600, timerSec: 600, origin: 'device' },
      { startSec: 600, endSec: 1200, timerSec: 600, origin: 'device' },
    ],
  });
  assert.match(xml, /VO2 max &lt;4 × 4&gt;/);

  assert.match(xml, /<Activity Sport="Biking">/);
  assert.match(xml, /<Lap StartTime="2026-11-20T17:30:00Z"><TotalTimeSeconds>600<\/TotalTimeSeconds>/);
  assert.match(xml, /<Lap StartTime="2026-11-20T17:40:00Z"><TotalTimeSeconds>600<\/TotalTimeSeconds>/);
  assert.equal(xml.match(/<Trackpoint>/g)?.length, 1201);
  assert.match(xml, /<Time>2026-11-20T17:41:40Z<\/Time>.*<DistanceMeters>6650<\/DistanceMeters>.*<HeartRateBpm><Value>143<\/Value><\/HeartRateBpm>.*<Cadence>90<\/Cadence>.*<Watts>260<\/Watts>/);
});

test('TCX writer keeps activities without power or distance readable', () => {
  const xml = buildActivityTcx({
    sport: 'BIKING', title: 'Recovery spin', startedAt, durationSec: 60, distanceMeters: null,
    points: [{ elapsedSec: 0, heartRateBpm: 110 }, { elapsedSec: 60, heartRateBpm: 115 }],
  });
  assert.match(xml, /<HeartRateBpm><Value>115<\/Value><\/HeartRateBpm>/);
  assert.doesNotMatch(xml, /<Watts>/);
});

test('post description shows the recorded power, load and heart rate', () => {
  const points = ridePoints(1200);
  const stats = statsFromPoints(points, 1200, 41.4);
  assert.equal(stats.averagePowerWatts, 210);
  assert.ok(stats.normalizedPowerWatts !== null && stats.normalizedPowerWatts > 210);
  const draft = buildStravaPostDraft({ title: '  VO2 max 4 × 4  ', stats, recordedRide: { execution: null, points } });
  assert.equal(draft.name, 'VO2 max 4 × 4');
  assert.equal(draft.description, `Avg 210 W, NP ${stats.normalizedPowerWatts} W, TSS 41\nHR ${stats.averageHeartRateBpm} avg, ${stats.maxHeartRateBpm} max`);
});

test('post text is validated before upload', () => {
  assert.deepEqual(validateStravaPostText({ name: ' Ride ', description: 'a\r\nb ' }), { ok: true, name: 'Ride', description: 'a\nb' });
  assert.equal(validateStravaPostText({ name: '' }).ok, false);
  assert.equal(validateStravaPostText({ name: 'x'.repeat(121) }).ok, false);
});

test('Strava write scope checks accept space or comma lists', () => {
  assert.equal(hasStravaWriteScope('read,activity:read_all,activity:write'), true);
  assert.equal(hasStravaWriteScope('read activity:write'), true);
  assert.equal(hasStravaWriteScope('activity:read activity:read_all'), false);
  assert.equal(hasStravaWriteScope(null), false);
  assert.equal(STRAVA_REQUESTED_SCOPES, 'activity:write');
});

test('connect return paths stay inside the athlete app', () => {
  assert.equal(safeStravaReturnPath('/athlete/session/3?post=strava'), '/athlete/session/3?post=strava');
  assert.equal(safeStravaReturnPath('https://evil.example/athlete'), null);
  assert.equal(safeStravaReturnPath('//evil.example/athlete'), null);
  assert.equal(safeStravaReturnPath('/athlete/../api/x'), null);
  assert.equal(safeStravaReturnPath('/unknown/1'), null);
});

type Call = { url: string; method: string; body: unknown };

function mockFetch(responses: Array<{ status: number; body: unknown }>) {
  const calls: Call[] = [];
  const fetch = async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body });
    const next = responses.shift();
    if (!next) throw new Error('unexpected request');
    return new Response(JSON.stringify(next.body), { status: next.status, headers: { 'content-type': 'application/json' } });
  };
  return { calls, fetch };
}

const uploadInput = { file: '<xml/>', filename: 'ride.tcx', name: 'VO2 max', description: 'line', externalId: 'tempo-activity-7' };

test('upload client posts multipart TCX and polls until Strava returns the activity', async () => {
  const { calls, fetch } = mockFetch([
    { status: 201, body: { id: 16486788, id_str: '16486788', external_id: 'tempo-activity-7', error: null, status: 'Your activity is still being processed.', activity_id: null } },
    { status: 200, body: { id_str: '16486788', error: null, status: 'Your activity is still being processed.', activity_id: null } },
    { status: 200, body: { id_str: '16486788', error: null, status: 'Your activity is ready.', activity_id: 9876543210123 } },
  ]);
  const sleeps: number[] = [];
  const client = createStravaUploadClient({ baseUrl: 'http://127.0.0.1:9/api/v3/', fetch, sleep: async (ms) => { sleeps.push(ms); } });
  const submitted = await client.submit('token', uploadInput);
  assert.deepEqual(submitted, { status: 'processing', uploadId: '16486788' });
  assert.equal(calls[0].url, 'http://127.0.0.1:9/api/v3/uploads');
  assert.equal(calls[0].method, 'POST');
  const form = calls[0].body as FormData;
  assert.equal(form.get('data_type'), 'tcx');
  assert.equal(form.get('name'), 'VO2 max');
  assert.equal(form.get('description'), 'line');
  assert.equal(form.get('external_id'), 'tempo-activity-7');
  assert.equal((form.get('file') as File).name, 'ride.tcx');

  const done = await client.waitForActivity('token', '16486788');
  assert.deepEqual(done, { status: 'posted', activityId: '9876543210123' });
  assert.equal(calls[2].url, 'http://127.0.0.1:9/api/v3/uploads/16486788');
  assert.deepEqual(sleeps, [1500, 1500]);
});

test('upload client links duplicates to the existing Strava activity', async () => {
  assert.equal(duplicateActivityId('ride.tcx duplicate of activity 21234316'), '21234316');
  assert.equal(duplicateActivityId("ride.tcx duplicate of <a href='/activities/555'>Morning Ride</a>"), '555');
  const { fetch } = mockFetch([
    { status: 201, body: { id_str: '1', error: null, status: 'Your activity is still being processed.', activity_id: null } },
    { status: 200, body: { id_str: '1', error: 'ride.tcx duplicate of activity 21234316', status: 'There was an error processing your activity.', activity_id: null } },
  ]);
  const client = createStravaUploadClient({ baseUrl: 'http://127.0.0.1:9', fetch, sleep: async () => {} });
  assert.deepEqual(await client.submit('token', uploadInput), { status: 'processing', uploadId: '1' });
  assert.deepEqual(await client.waitForActivity('token', '1'), { status: 'duplicate', activityId: '21234316' });
});

test('upload client reports processing errors, auth failures and slow uploads', async () => {
  const failing = mockFetch([
    { status: 200, body: { id_str: '2', error: 'Improperly formatted <b>data</b>.', status: 'There was an error processing your activity.', activity_id: null } },
  ]);
  const failed = await createStravaUploadClient({ baseUrl: 'http://127.0.0.1:9', fetch: failing.fetch, sleep: async () => {} }).waitForActivity('t', '2');
  assert.deepEqual(failed, { status: 'failed', error: 'Strava couldn’t use this activity: Improperly formatted data.' });

  const unauthorized = mockFetch([{ status: 401, body: { message: 'Authorization Error', errors: [{ field: 'activity:write_permission', code: 'missing' }] } }]);
  await assert.rejects(
    createStravaUploadClient({ baseUrl: 'http://127.0.0.1:9', fetch: unauthorized.fetch }).submit('t', uploadInput),
    (error: Error & { reconnect?: boolean }) => error.reconnect === true && /Reconnect Strava/.test(error.message),
  );

  const busy = mockFetch([{ status: 500, body: null }]);
  await assert.rejects(createStravaUploadClient({ baseUrl: 'http://127.0.0.1:9', fetch: busy.fetch }).submit('t', uploadInput), /isn’t responding/);

  const slow = mockFetch(Array.from({ length: 3 }, () => ({ status: 200, body: { id_str: '3', error: null, status: 'Your activity is still being processed.', activity_id: null } })));
  const pending = await createStravaUploadClient({ baseUrl: 'http://127.0.0.1:9', fetch: slow.fetch, sleep: async () => {}, maxPolls: 3 }).waitForActivity('t', '3');
  assert.deepEqual(pending, { status: 'processing', uploadId: '3' });
});

test('a stalled Strava poll keeps the upload pending so it can be resumed', async () => {
  const client = createStravaUploadClient({
    baseUrl: 'http://127.0.0.1:9',
    pollIntervalMs: 1000,
    pollBudgetMs: 1100,
    sleep: async () => {},
    fetch: async (_url, init) => {
      await delay(5000, undefined, { signal: init?.signal ?? undefined });
      throw new Error('Polling should time out before the response arrives');
    },
  });
  assert.deepEqual(await client.waitForActivity('t', '42'), { status: 'processing', uploadId: '42' });
});

test('normalized power is left out when power covers less than half the ride', () => {
  const stats = statsFromPoints([{ elapsedSec: 0, powerWatts: 150 }, { elapsedSec: 3600, powerWatts: 150 }], 3600, null);
  assert.equal(stats.averagePowerWatts, 150);
  assert.equal(stats.normalizedPowerWatts, null);
});
