import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Encoder, Profile } from '@garmin/fitsdk';
import { NextRequest } from 'next/server.js';
import { account, authState, savedSessions } from './fixtures/activity-import-routes.mjs';

const fixture = new URL('./fixtures/activity-import-routes.mjs', import.meta.url);
// Run the real auth guard, handlers, multipart parser and format services with local auth and storage fixtures.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/auth' || specifier === './prisma.ts') return nextResolve(fixture.href, context);
    if (specifier === 'next/server') return nextResolve('next/server.js', context);
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../${specifier.slice(2)}.ts`, import.meta.url).href, context);
    return nextResolve(specifier, context);
  },
});

let previewActivity;
let importActivity;
try {
  ({ POST: previewActivity } = await import('../app/api/athlete/activities/import/preview/route.ts'));
  ({ POST: importActivity } = await import('../app/api/athlete/activities/import/route.ts'));
} finally {
  hooks.deregister();
}

const tcx = `<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities><Activity Sport="Running"><Id>2026-11-07T09:00:00Z</Id><Name>Morning run</Name>
    <Lap StartTime="2026-11-07T09:00:00Z"><TotalTimeSeconds>120</TotalTimeSeconds><DistanceMeters>250</DistanceMeters></Lap>
  </Activity></Activities>
</TrainingCenterDatabase>`;
const gpx = `<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1">
  <trk><name>Morning ride</name><trkseg>
    <trkpt lat="59.900" lon="10.700"><time>2026-11-07T09:00:00Z</time></trkpt>
    <trkpt lat="59.901" lon="10.700"><time>2026-11-07T09:02:00Z</time></trkpt>
  </trkseg></trk>
</gpx>`;

function makeFit() {
  const startTime = new Date('2026-11-07T09:00:00Z');
  const timestamp = (startTime.getTime() - Date.UTC(1989, 11, 31)) / 1000 + 120;
  const encoder = new Encoder();
  encoder.onMesg(Profile.MesgNum.FILE_ID, { type: 'activity', manufacturer: 'garmin', product: 1, timeCreated: startTime });
  encoder.onMesg(Profile.MesgNum.SESSION, { sport: 'swimming', startTime, timestamp, totalElapsedTime: 120, totalDistance: 100 });
  encoder.onMesg(Profile.MesgNum.ACTIVITY, { timestamp, localTimestamp: timestamp, numSessions: 1, type: 'manual' });
  return encoder.close();
}

function request(format, file, fields = {}) {
  const form = new FormData();
  form.set('file', new Blob([file]), `activity.${format}`);
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return new NextRequest('http://localhost/api/athlete/activities/import', { method: 'POST', body: form });
}

test.beforeEach(() => {
  authState.session = { user: account };
  savedSessions.length = 0;
});

test('activity import routes require sign-in before reading an upload', async () => {
  authState.session = null;
  for (const handler of [previewActivity, importActivity]) {
    const upload = request('gpx', gpx);
    const response = await handler(upload);
    assert.equal(response.status, 401);
    assert.deepEqual(await response.clone().json(), { error: 'Sign in to continue.' });
    assert.equal(upload.bodyUsed, false);
  }
});

test('activity import routes require a sport for GPX', async () => {
  for (const handler of [previewActivity, importActivity]) {
    const response = await handler(request('gpx', gpx, { confirmed: 'true', pairingChoice: 'separate' }));
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: 'Choose Running, Cycling, or Swimming for this GPX activity.' });
  }
  assert.equal(savedSessions.length, 0);
});

test('activity import routes reject a sport on TCX and an invalid GPX sport', async () => {
  for (const handler of [previewActivity, importActivity]) {
    const withSport = await handler(request('tcx', tcx, { sport: 'RUNNING', confirmed: 'true', pairingChoice: 'separate' }));
    assert.equal(withSport.status, 400);
    assert.deepEqual(await withSport.json(), { error: 'Only GPX files need a sport.' });
    const invalid = await handler(request('gpx', gpx, { sport: 'ROWING', confirmed: 'true', pairingChoice: 'separate' }));
    assert.equal(invalid.status, 400);
    assert.deepEqual(await invalid.json(), { error: 'Choose Running, Cycling, or Swimming for this GPX activity.' });
  }
  assert.equal(savedSessions.length, 0);
});

test('saving still requires confirmation and a pairing choice', async () => {
  const unconfirmed = await importActivity(request('tcx', tcx));
  assert.equal(unconfirmed.status, 400);
  assert.deepEqual(await unconfirmed.json(), { error: 'Check the activity, then choose Import activity.' });

  const noChoice = await importActivity(request('tcx', tcx, { confirmed: 'true' }));
  assert.equal(noChoice.status, 400);
  assert.deepEqual(await noChoice.json(), { error: 'Choose a planned workout, or save this on its own.' });
  assert.equal(savedSessions.length, 0);
});

for (const [format, file, sport] of [['tcx', tcx, 'RUNNING'], ['fit', makeFit(), 'SWIMMING'], ['gpx', gpx, 'BIKING']]) {
  test(`${format.toUpperCase()} preview is read-only and import distinguishes new saves from duplicates`, async () => {
    const fields = format === 'gpx' ? { sport } : {};
    const preview = await previewActivity(request(format, file, fields));
    assert.equal(preview.status, 200);
    const previewData = await preview.json();
    assert.equal(previewData.sourceFormat, format);
    assert.equal(previewData.activity.sport, sport);
    assert.equal(previewData.duplicate, false);
    assert.deepEqual(previewData.candidates, []);
    assert.equal(savedSessions.length, 0);

    const saveFields = { ...fields, confirmed: 'true', pairingChoice: 'separate' };
    const first = await importActivity(request(format, file, saveFields));
    assert.equal(first.status, 201);
    const result = await first.json();
    assert.equal(result.duplicate, false);
    assert.deepEqual(result.activity, previewData.activity);
    assert.equal(result.sessionId, savedSessions[0]?.id);
    assert.equal(result.href, `/athlete/session/${result.sessionId}?from=activity`);
    assert.equal(savedSessions.length, 1);

    const repeatFields = format === 'gpx' ? { ...saveFields, sport: 'RUNNING' } : saveFields;
    const repeat = await importActivity(request(format, file, repeatFields));
    assert.equal(repeat.status, 200);
    assert.deepEqual(await repeat.json(), { ...result, duplicate: true });
    assert.equal(savedSessions.length, 1);
  });
}
