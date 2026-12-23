import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { pairedTrainerBootScript, pairedTrainerKey } from '../lib/ride/paired-trainer-key.ts';
import { readPairedTrainer, rememberPairedTrainer } from '../lib/ride/paired-trainer.ts';
import { isSetupPage, nextSetupStep, setupCompletion, setupFlow, setupPath } from '../lib/ride/setup-steps.ts';
import { safeStravaOAuthReturn, stravaOAuthDestination } from '../lib/strava-post.ts';

test('setup progress follows device and account state and each step has one next destination', () => {
  assert.deepEqual(setupCompletion(false, null, false), { trainer: false, ftp: false, strava: false });
  assert.deepEqual(setupCompletion(true, 250, false), { trainer: true, ftp: true, strava: false });
  assert.deepEqual(setupCompletion(false, 250, true), { trainer: false, ftp: true, strava: true });
  assert.deepEqual(setupCompletion(true, 250, true), { trainer: true, ftp: true, strava: true });
  assert.equal(setupPath(nextSetupStep('ftp')), '/athlete/setup/strava');
  assert.equal(nextSetupStep('strava'), 'trainer');
  assert.equal(nextSetupStep('trainer'), 'done');
  assert.equal(isSetupPage('done'), true);
  assert.equal(isSetupPage('unknown'), false);
});

test('the online step exists only where riding online does, between FTP and Strava', () => {
  assert.deepEqual(setupFlow(false).map(({ id }) => id), ['ftp', 'strava', 'trainer']);
  assert.deepEqual(setupFlow(true).map(({ id }) => id), ['ftp', 'online', 'strava', 'trainer']);
  assert.equal(nextSetupStep('ftp', true), 'online');
  assert.equal(nextSetupStep('online', true), 'strava');
  assert.equal(isSetupPage('online'), false);
  assert.equal(isSetupPage('online', true), true);
});

test('trainer storage keeps a stable snapshot, reads external updates, and handles blocked storage', (t) => {
  const data = new Map<string, string>();
  let writable = true;
  const localStorage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      if (!writable) throw new Error('Storage blocked.');
      data.set(key, value);
    },
  };
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'window', prior);
    else Reflect.deleteProperty(globalThis, 'window');
  });
  assert.equal(readPairedTrainer(), null);
  rememberPairedTrainer({ id: 'trainer-1', name: ' KICKR CORE ' });
  const saved = readPairedTrainer();
  assert.equal(saved?.name, 'KICKR CORE');
  assert.equal(saved?.id, 'trainer-1');
  assert.ok(saved && saved.pairedAt > 0);
  assert.deepEqual(JSON.parse(data.get(pairedTrainerKey) ?? 'null'), saved);
  assert.equal(readPairedTrainer(), saved);

  data.set(pairedTrainerKey, JSON.stringify({ name: 'New trainer', id: 'trainer-2', pairedAt: Date.now() }));
  assert.equal(readPairedTrainer()?.name, 'New trainer');
  data.set(pairedTrainerKey, '{broken');
  assert.equal(readPairedTrainer(), null);
  data.set(pairedTrainerKey, JSON.stringify({ name: 'Invalid timestamp', id: 'trainer', pairedAt: -1 }));
  assert.equal(readPairedTrainer(), null);

  writable = false;
  rememberPairedTrainer({ id: 'trainer-3' });
  assert.equal(readPairedTrainer()?.name, 'Smart trainer');
});

test('Strava setup accepts a fixed return key and retains the activity-review allowlist', () => {
  assert.equal(safeStravaOAuthReturn('setup'), 'setup');
  assert.equal(safeStravaOAuthReturn('/athlete/setup/done'), null);
  assert.equal(safeStravaOAuthReturn('https://example.com'), null);
  assert.equal(stravaOAuthDestination('setup', 'connected'), '/athlete/setup/trainer');
  assert.equal(stravaOAuthDestination('setup', 'connected:revoke-error'), '/athlete/setup/trainer');
  assert.equal(stravaOAuthDestination('setup', 'cancelled'), '/athlete/setup/strava');
  assert.equal(stravaOAuthDestination('/athlete/session/7?post=strava', 'connected'), '/athlete/session/7?post=strava');
  assert.equal(stravaOAuthDestination('//example.com', 'connected'), '/settings#connections');
});


test('the first-paint trainer marker only appears for a valid pairing record', () => {
  function boot(raw: string) {
    const dataset = {};
    runInNewContext(pairedTrainerBootScript, {
      localStorage: { getItem: (key: string) => key === pairedTrainerKey ? raw : null },
      document: { documentElement: { dataset } },
    });
    return dataset;
  }

  const trainer = { id: 'trainer-1', name: 'KICKR CORE', pairedAt: 1000 };
  assert.deepEqual(boot(JSON.stringify(trainer)), { pairedTrainerAtBoot: '' });
  assert.deepEqual(boot('{broken'), {});
  assert.deepEqual(boot(JSON.stringify({ ...trainer, pairedAt: -1 })), {});
});
