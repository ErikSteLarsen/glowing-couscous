import assert from 'node:assert/strict';
import test from 'node:test';
import { StravaRevokedError, stravaService } from '../lib/strava-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

function revokedRefreshResponse() {
  return Response.json({
    message: 'Bad Request',
    errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }],
  }, { status: 400 });
}

test('Strava refresh and disconnect in PostgreSQL', { skip: disposableDatabaseSkip }, async (context) => {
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

  // The service's shared Prisma client keeps the schema it connected to on first use.
  await withDisposableDatabase(async (db) => {
    for (const staleRefreshRevoked of [false, true]) {
      await context.test(staleRefreshRevoked
        ? 'a revoked response from an old refresh keeps a reconnected account'
        : 'concurrent refresh callers reuse the token from a reconnect during refresh', async (t) => {
        const started = Promise.withResolvers<void>();
        const resume = Promise.withResolvers<void>();
        const expiresAt = Math.floor(Date.now() / 1000) + 7200;
        const athleteId = staleRefreshRevoked ? 100 : 99;
        let refreshes = 0;
        t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
          assert.ok(options.body instanceof URLSearchParams);
          if (options.body.get('grant_type') === 'refresh_token') {
            refreshes += 1;
            assert.equal(options.body.get('refresh_token'), 'original-refresh');
            started.resolve();
            await resume.promise;
            return staleRefreshRevoked ? revokedRefreshResponse()
              : Response.json({ access_token: 'stale-access', refresh_token: 'stale-refresh', expires_at: expiresAt });
          }
          const isReconnect = options.body.get('code') === 'reconnect';
          return Response.json({
            athlete: { id: athleteId },
            access_token: isReconnect ? 'reconnected-access' : 'original-access',
            refresh_token: isReconnect ? 'reconnected-refresh' : 'original-refresh',
            expires_at: isReconnect ? expiresAt : 1,
          });
        });

        const user = await db.user.create({ data: { email: `refresh-${athleteId}@example.test` } });
        await stravaService.connectAccount(user.id, 'original', 'activity:write');
        const first = stravaService.writeTokenForUser(user.id);
        await started.promise;
        const second = stravaService.writeTokenForUser(user.id);
        try {
          await stravaService.connectAccount(user.id, 'reconnect', 'activity:write');
        } finally {
          resume.resolve();
        }
        assert.deepEqual(await Promise.all([first, second]), ['reconnected-access', 'reconnected-access']);
        assert.equal(await stravaService.writeTokenForUser(user.id), 'reconnected-access');
        assert.equal(refreshes, 1);
      });
    }

    await context.test('a revoked refresh token removes the connection and asks to reconnect', async (t) => {
      t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
        assert.ok(options.body instanceof URLSearchParams);
        if (options.body.get('grant_type') === 'refresh_token') return revokedRefreshResponse();
        return Response.json({ athlete: { id: 101 }, access_token: 'old-access', refresh_token: 'old-refresh', expires_at: 1 });
      });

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

    await context.test('disconnecting deletes Strava imports and keeps rides recorded here', async (t) => {
      const fetch = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
        if (String(url).endsWith('/oauth/revoke')) {
          assert.ok(options.body instanceof URLSearchParams);
          assert.equal(options.body.get('token'), 'refresh');
          return new Response(null, { status: 200 });
        }
        assert.match(String(url), /\/oauth\/token$/);
        return Response.json({ athlete: { id: 102 }, access_token: 'access', refresh_token: 'refresh', expires_at: Math.floor(Date.now() / 1000) + 7200 });
      });

      const user = await db.user.create({ data: { email: 'disconnect@example.test' } });
      const { connection } = await stravaService.connectAccount(user.id, 'code', 'activity:write');
      const save = async (data: {
        metricsSource: string;
        externalSource?: string;
        externalActivityId?: string;
        recordedWith?: string;
        stravaPostActivityId?: string;
      }) => {
        const session = await db.session.create({ data: { athleteId: user.id, status: 'completed', source: 'activity-import', title: 'Ride', sport: 'BIKING', date: new Date() } });
        return db.activity.create({ data: { athleteId: user.id, sessionId: session.id, durationSec: 600, completedAt: new Date(), zoneDistributionJson: '{}', segmentsJson: '[]', ...data } });
      };
      const imported = await save({ metricsSource: 'strava-import', externalSource: 'STRAVA', externalActivityId: '1' });
      const recorded = await save({ metricsSource: 'file-import', recordedWith: 'ride', stravaPostActivityId: '77' });
      await db.stravaInboxActivity.create({ data: {
        connectionId: connection.id, stravaActivityId: '1', title: 'Ride', sportType: 'Ride', startedAt: new Date(), durationSec: 600,
      } });
      await db.stravaWebhookEvent.createMany({ data: [
        { eventKey: 'activity-1', ownerAthleteId: connection.athleteId, objectId: '1', objectType: 'activity', aspectType: 'create', eventTime: 1, subscriptionId: 1 },
        { eventKey: 'activity-2', ownerAthleteId: '900', objectId: '2', objectType: 'activity', aspectType: 'create', eventTime: 1, subscriptionId: 1 },
      ] });

      assert.deepEqual(await stravaService.disconnectForUser(user.id), { disconnected: true, removedActivities: 1, providerRevoked: true });
      assert.equal(fetch.mock.callCount(), 2);
      const left = await db.activity.findMany({ where: { athleteId: user.id }, select: { id: true, stravaPostActivityId: true } });
      assert.deepEqual(left, [{ id: recorded.id, stravaPostActivityId: '77' }]);
      assert.equal(await db.session.count({ where: { id: imported.sessionId } }), 0);
      assert.equal(await db.stravaConnection.count({ where: { userId: user.id } }), 0);
      assert.equal(await db.stravaInboxActivity.count({ where: { connectionId: connection.id } }), 0);
      assert.deepEqual(await db.stravaWebhookEvent.findMany({ select: { eventKey: true } }), [{ eventKey: 'activity-2' }]);
    });
  });
});
