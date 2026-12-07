// Must stay the first import: it sets DATABASE_URL before the shared client is built.
import { sharedClientSchema } from './shared-client-schema.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stravaService } from '../lib/strava-service.ts';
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
    const scopes = 'activity:read activity:write';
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
  }, sharedClientSchema);
});
