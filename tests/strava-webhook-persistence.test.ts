import assert from 'node:assert/strict';
import test from 'node:test';
import { stravaService } from '../lib/strava-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('Strava activity update and receipt commit together and redelivery preserves a fresh import', { skip: disposableDatabaseSkip }, async (context) => {
  const env = {
    STRAVA_CLIENT_ID: 'test-client',
    STRAVA_CLIENT_SECRET: 'test-secret',
    STRAVA_TOKEN_ENCRYPTION_KEY: '34'.repeat(32),
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    context.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  let title = 'Original ride';
  let isPrivate = false;
  const provider = context.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.endsWith('/oauth/token')) return Response.json({
      athlete: { id: 99 },
      access_token: 'test-access',
      refresh_token: 'test-refresh',
      expires_at: Math.floor(Date.now() / 1000) + 7200,
    });
    if (url.includes('/streams?')) return Response.json({});
    const ride = { id: 42, athlete: { id: 99 }, name: title, sport_type: 'Ride', start_date: '2026-09-30T07:00:00Z', elapsed_time: 1800, distance: 5000, private: isPrivate };
    if (url.includes('/athlete/activities?')) return Response.json([ride]);
    assert.ok(url.endsWith('/activities/42'));
    return Response.json(ride);
  });

  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { email: 'webhook@example.test', role: 'ATHLETE' } });
    await stravaService.connectAccount(athlete.id, 'code', 'activity:read');
    await stravaService.syncRecentActivities(athlete.id);
    const imported = await stravaService.importActivityForUser(athlete.id, '42', null);
    assert.ok(imported.ok);

    title = 'Updated ride';
    const receipt = { ownerAthleteId: '99', objectId: '42', objectType: 'activity', aspectType: 'update', updates: { title }, eventTime: 1, subscriptionId: 1 };
    const eventId = await stravaService.enqueueWebhookEvent(receipt);
    assert.ok(eventId);
    await db.$executeRaw`ALTER TABLE "StravaWebhookEvent" ADD CONSTRAINT receipt_unavailable CHECK ("status" <> 'processed')`;
    await stravaService.processWebhookEvent(eventId);
    assert.equal((await db.stravaWebhookEvent.findUniqueOrThrow({ where: { id: eventId } })).status, 'pending');
    assert.equal((await db.stravaInboxActivity.findFirstOrThrow()).title, 'Original ride');
    assert.equal(await db.activity.count({ where: { id: imported.activityId } }), 1);

    await db.$executeRaw`ALTER TABLE "StravaWebhookEvent" DROP CONSTRAINT receipt_unavailable`;
    await db.stravaWebhookEvent.update({ where: { id: eventId }, data: { nextAttemptAt: new Date(0) } });
    await Promise.all([stravaService.processWebhookEvent(eventId), stravaService.processWebhookEvent(eventId)]);
    assert.equal((await db.stravaWebhookEvent.findUniqueOrThrow({ where: { id: eventId } })).status, 'processed');
    assert.equal((await db.stravaInboxActivity.findFirstOrThrow()).title, title);
    assert.equal(await db.activity.count({ where: { id: imported.activityId } }), 0);

    const reimported = await stravaService.importActivityForUser(athlete.id, '42', null);
    assert.ok(reimported.ok);
    const callsBeforeRedelivery = provider.mock.callCount();
    assert.equal(await stravaService.enqueueWebhookEvent(receipt), eventId);
    await stravaService.processWebhookEvent(eventId);
    assert.equal(provider.mock.callCount(), callsBeforeRedelivery);
    assert.equal(await db.activity.count({ where: { id: reimported.activityId } }), 1);

    await context.test('stale inbox entries cannot expose or import activities that became private', async () => {
      await db.session.delete({ where: { id: reimported.sessionId } });
      isPrivate = true;
      const beforePrivateCheck = provider.mock.callCount();
      await assert.rejects(stravaService.detailsForUser(athlete.id, '42'), { status: 404 });
      await assert.rejects(stravaService.importActivityForUser(athlete.id, '42', null), { status: 404 });
      assert.equal(provider.mock.callCount() - beforePrivateCheck, 2);
      assert.equal(await db.activity.count({ where: { athleteId: athlete.id } }), 0);
    });
  });
});

test('Strava deauthorization with the documented string payload removes the connection', { skip: disposableDatabaseSkip }, async (context) => {
  const env = {
    STRAVA_CLIENT_ID: 'test-client',
    STRAVA_CLIENT_SECRET: 'test-secret',
    STRAVA_TOKEN_ENCRYPTION_KEY: '35'.repeat(32),
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    context.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  context.mock.method(globalThis, 'fetch', async () => Response.json({
    athlete: { id: 77 },
    access_token: 'test-access',
    refresh_token: 'test-refresh',
    expires_at: Math.floor(Date.now() / 1000) + 7200,
  }));

  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { email: 'deauth@example.test', role: 'ATHLETE' } });
    await stravaService.connectAccount(athlete.id, 'code', 'activity:read');
    assert.equal(await db.stravaConnection.count(), 1);

    const eventId = await stravaService.enqueueWebhookEvent({
      ownerAthleteId: '77', objectId: '77', objectType: 'athlete', aspectType: 'update',
      updates: { authorized: 'false' }, eventTime: Math.floor(Date.now() / 1000) + 60, subscriptionId: 1,
    });
    assert.ok(eventId);
    await stravaService.processWebhookEvent(eventId);
    assert.equal(await db.stravaConnection.count(), 0);
  });
});
