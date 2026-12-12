import assert from 'node:assert/strict';
import test from 'node:test';
import { StravaRevokedError, stravaService } from '../lib/strava-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('concurrent refresh callers reuse the token from a reconnect during refresh', { skip: disposableDatabaseSkip }, async (context) => {
  const env = {
    STRAVA_CLIENT_ID: 'test-client',
    STRAVA_CLIENT_SECRET: 'test-secret',
    STRAVA_TOKEN_ENCRYPTION_KEY: '12'.repeat(32),
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    context.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const started = Promise.withResolvers<void>();
  const resume = Promise.withResolvers<void>();
  const expiresAt = Math.floor(Date.now() / 1000) + 7200;
  let refreshes = 0;
  context.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    assert.ok(options.body instanceof URLSearchParams);
    if (options.body.get('grant_type') === 'refresh_token') {
      refreshes += 1;
      assert.equal(options.body.get('refresh_token'), 'original-refresh');
      started.resolve();
      await resume.promise;
      return Response.json({ access_token: 'stale-access', refresh_token: 'stale-refresh', expires_at: expiresAt });
    }
    const isReconnect = options.body.get('code') === 'reconnect';
    return Response.json({
      athlete: { id: 99 },
      access_token: isReconnect ? 'reconnected-access' : 'original-access',
      refresh_token: isReconnect ? 'reconnected-refresh' : 'original-refresh',
      expires_at: isReconnect ? expiresAt : 1,
    });
  });

  await withDisposableDatabase(async (db) => {
    const user = await db.user.create({ data: { email: 'refresh@example.test' } });
    const scopes = 'activity:write';
    await stravaService.connectAccount(user.id, 'original', scopes);
    const first = stravaService.writeTokenForUser(user.id);
    await started.promise;
    const second = stravaService.writeTokenForUser(user.id);
    try {
      await stravaService.connectAccount(user.id, 'reconnect', scopes);
    } finally {
      resume.resolve();
    }
    assert.deepEqual(await Promise.all([first, second]), ['reconnected-access', 'reconnected-access']);
    assert.equal(await stravaService.writeTokenForUser(user.id), 'reconnected-access');
    assert.equal(refreshes, 1);
  });
});

function stravaEnv(context: test.TestContext) {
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
}

test('a revoked refresh token removes the connection and asks to reconnect', { skip: disposableDatabaseSkip }, async (context) => {
  stravaEnv(context);
  context.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    assert.ok(options.body instanceof URLSearchParams);
    if (options.body.get('grant_type') === 'refresh_token') {
      return Response.json({ message: 'Bad Request', errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }] }, { status: 400 });
    }
    return Response.json({ athlete: { id: 101 }, access_token: 'old-access', refresh_token: 'old-refresh', expires_at: 1 });
  });

  await withDisposableDatabase(async (db) => {
    const user = await db.user.create({ data: { email: 'revoked@example.test' } });
    await stravaService.connectAccount(user.id, 'code', 'activity:write');
    await assert.rejects(stravaService.writeTokenForUser(user.id), (error: Error) => {
      assert.ok(error instanceof StravaRevokedError);
      assert.match(error.message, /Connect Strava again/);
      return true;
    });
    assert.equal(await db.stravaConnection.count({ where: { userId: user.id } }), 0);
    assert.equal((await stravaService.connectionForUser(user.id)).connected, false);
  });
});

test('disconnecting deletes Strava imports and keeps rides recorded here', { skip: disposableDatabaseSkip }, async (context) => {
  stravaEnv(context);
  context.mock.method(globalThis, 'fetch', async (url: string) => (String(url).includes('revoke')
    ? new Response(null, { status: 200 })
    : Response.json({ athlete: { id: 102 }, access_token: 'access', refresh_token: 'refresh', expires_at: Math.floor(Date.now() / 1000) + 7200 })));

  await withDisposableDatabase(async (db) => {
    const user = await db.user.create({ data: { email: 'disconnect@example.test' } });
    await stravaService.connectAccount(user.id, 'code', 'activity:write');
    const save = async (data: { metricsSource: string; externalSource?: string; externalActivityId?: string; recordedWith?: string; stravaPostActivityId?: string }) => {
      const session = await db.session.create({ data: { athleteId: user.id, status: 'completed', source: 'activity-import', title: 'Ride', sport: 'BIKING', date: new Date() } });
      return db.activity.create({ data: { athleteId: user.id, sessionId: session.id, durationSec: 600, completedAt: new Date(), zoneDistributionJson: '{}', segmentsJson: '[]', ...data } });
    };
    await save({ metricsSource: 'strava-import', externalSource: 'STRAVA', externalActivityId: '1' });
    const recorded = await save({ metricsSource: 'file-import', recordedWith: 'ride', stravaPostActivityId: '77' });

    const result = await stravaService.disconnectForUser(user.id);
    assert.equal(result.disconnected, true);
    assert.equal(result.removedActivities, 1);
    const left = await db.activity.findMany({ where: { athleteId: user.id }, select: { id: true, stravaPostActivityId: true } });
    assert.deepEqual(left, [{ id: recorded.id, stravaPostActivityId: '77' }]);
    assert.equal(await db.stravaConnection.count({ where: { userId: user.id } }), 0);
  });
});
