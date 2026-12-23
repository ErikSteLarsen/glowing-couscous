import { sharedClientSchema } from './shared-client-schema.ts';
import { stravaPostService } from '../lib/strava-post-service.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { StravaFullError, StravaRevokedError, stravaService } from '../lib/strava-service.ts';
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
    const cleared = { stravaPostActivityId: null, stravaPostUploadId: null, stravaPostStartedAt: null, stravaPostedAt: null };
    async function saveRide(athleteId: number, posted = true) {
      const session = await db.session.create({ data: { athleteId, status: 'completed', source: 'activity-import', title: 'Ride', date: new Date() } });
      return db.activity.create({ data: {
        athleteId, sessionId: session.id, durationSec: 600, completedAt: new Date(), zoneDistributionJson: '{}',
        segmentsJson: '[]', recordedWith: 'ride', metricsSource: 'file-import',
        telemetryJson: JSON.stringify({ version: 1, laps: [], points: [{ elapsedSec: 0 }, { elapsedSec: 600 }] }),
        ...(posted ? { stravaPostActivityId: '77', stravaPostUploadId: '88', stravaPostStartedAt: new Date(), stravaPostedAt: new Date() } : {}),
      } });
    }
    const readRide = (id: number) => db.activity.findUniqueOrThrow({ where: { id } });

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
        const ride = await saveRide(user.id);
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
        assert.deepEqual(await readRide(ride.id), ride);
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
      const ride = await saveRide(user.id);
      await assert.rejects(stravaService.writeTokenForUser(user.id), (error: Error) => {
        assert.ok(error instanceof StravaRevokedError);
        assert.match(error.message, /Connect Strava again/);
        return true;
      });
      assert.equal(await db.stravaConnection.count({ where: { userId: user.id } }), 0);
      assert.deepEqual(await readRide(ride.id), { ...ride, ...cleared });
      assert.equal((await stravaService.connectionForUser(user.id)).connected, false);
    });

    await context.test('disconnecting revokes the connection and keeps uploaded rides', async (t) => {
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
      await stravaService.connectAccount(user.id, 'code', 'activity:write');
      const other = await db.user.create({ data: { email: 'other@example.test' } });
      const untouched = await saveRide(other.id);
      const recorded = await saveRide(user.id);
      assert.deepEqual(await stravaService.disconnectForUser(user.id), { disconnected: true, providerRevoked: true });
      assert.equal(fetch.mock.callCount(), 2);
      assert.deepEqual(await readRide(recorded.id), { ...recorded, ...cleared });
      assert.deepEqual(await readRide(untouched.id), untouched);
      assert.equal(await db.stravaConnection.count({ where: { userId: user.id } }), 0);
    });

    await context.test('a disconnect during upload prevents late IDs and a reconnect can link a duplicate', async (t) => {
      const user = await db.user.create({ data: { email: 'posting@example.test' } });
      const ride = await saveRide(user.id, false);
      let uploads = 0;
      t.mock.method(globalThis, 'fetch', async (url: string) => {
        if (String(url).endsWith('/oauth/token')) return Response.json({
          athlete: { id: 103 }, access_token: 'access', refresh_token: 'refresh', expires_at: Math.floor(Date.now() / 1000) + 7200,
        });
        if (String(url).endsWith('/oauth/revoke')) return new Response(null);
        uploads++;
        if (uploads === 3) return Response.json({ error: 'duplicate of activity 77' }, { status: 400 });
        await stravaService.disconnectForUser(user.id);
        return Response.json(uploads === 1 ? { id: 88 } : { activity_id: 77 });
      });
      const post = async () => {
        await stravaService.connectAccount(user.id, 'code', 'activity:write');
        return stravaPostService.postForUser(user.id, ride.id, { name: 'Ride' });
      };
      for (let attempt = 0; attempt < 2; attempt++) {
        const result = await post();
        assert.ok(!result.ok && result.status === 409);
        const saved = await readRide(ride.id);
        assert.deepEqual(saved, { ...saved, ...cleared });
      }
      const result = await post();
      assert.ok(result.ok && result.duplicate);
      assert.equal((await readRide(ride.id)).stravaPostActivityId, '77');
    });

    await context.test('nobody new connects once every place is taken, and a place opens on disconnect', async (t) => {
      const fetch = t.mock.method(globalThis, 'fetch', async (url: string) => String(url).endsWith('/oauth/revoke') ? new Response(null) : Response.json({
        athlete: { id: 104 }, access_token: 'access', refresh_token: 'refresh', expires_at: Math.floor(Date.now() / 1000) + 7200,
      }));
      const [holder] = await db.stravaConnection.findMany({ take: 1 });
      const newcomer = await db.user.create({ data: { email: 'newcomer@example.test' } });
      const taken = await db.stravaConnection.count();
      process.env.STRAVA_ATHLETE_LIMIT = String(taken);
      t.after(() => { delete process.env.STRAVA_ATHLETE_LIMIT; });
      assert.deepEqual((await stravaService.connectionForUser(newcomer.id)).places, { taken, limit: taken });
      await assert.rejects(stravaService.connectAccount(newcomer.id, 'code', 'activity:write'), StravaFullError);
      assert.equal(fetch.mock.callCount(), 0);
      assert.equal(await stravaService.hasPlaceFor(holder.userId), true);
      await stravaService.disconnectForUser(holder.userId);
      await stravaService.connectAccount(newcomer.id, 'code', 'activity:write');
      assert.equal(await db.stravaConnection.count(), taken);
    });
  }, { schema: sharedClientSchema });
});
