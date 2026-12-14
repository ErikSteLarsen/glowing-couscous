import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { simulatorWanted } from '../lib/dev-sim/activation.ts';
import { findSimulatorTraces, SIMULATOR_MARKERS } from '../scripts/check-no-sim-in-prod.mjs';
import { stravaOAuthBase } from '../lib/strava-service.ts';

function storage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
}

test('the simulator is off unless asked for', () => {
  assert.equal(simulatorWanted('', storage(), undefined), false);
  assert.equal(simulatorWanted('?x=1', storage(), '0'), false);
});

test('?sim=1 turns it on and is remembered; ?sim=0 turns it off and is remembered', () => {
  const store = storage();
  assert.equal(simulatorWanted('?sim=1', store, undefined), true);
  assert.equal(store.getItem('tempo-dev-sim'), '1');
  assert.equal(simulatorWanted('', store, undefined), true);
  assert.equal(simulatorWanted('?sim=0', store, '1'), false);
  assert.equal(simulatorWanted('', store, '1'), false);
});

test('localStorage and the dev-server variable also turn it on', () => {
  assert.equal(simulatorWanted('', storage({ 'tempo-dev-sim': '1' }), undefined), true);
  assert.equal(simulatorWanted('', storage(), '1'), true);
  assert.equal(simulatorWanted('', null, '1'), true);
});

test('the production-bundle check finds simulator strings and ignores clean output', () => {
  const root = mkdtempSync(join(tmpdir(), 'no-sim-'));
  mkdirSync(join(root, 'static'));
  writeFileSync(join(root, 'static', 'clean.js'), 'console.log("Connect trainer");');
  assert.deepEqual(findSimulatorTraces(root), []);
  for (const marker of SIMULATOR_MARKERS) {
    writeFileSync(join(root, 'static', 'leak.js'), `x("${marker}")`);
    assert.equal(findSimulatorTraces(root).some((hit) => hit.marker === marker), true, marker);
  }
});

test('the Strava OAuth override is accepted only for a local http address outside production', () => {
  const saved = { base: process.env.STRAVA_OAUTH_BASE_URL, env: process.env.NODE_ENV };
  const set = (base: string | undefined, env: string) => {
    if (base === undefined) delete process.env.STRAVA_OAUTH_BASE_URL; else process.env.STRAVA_OAUTH_BASE_URL = base;
    (process.env as Record<string, string>).NODE_ENV = env;
  };
  try {
    set('http://127.0.0.1:5175/oauth/', 'development');
    assert.equal(stravaOAuthBase(), 'http://127.0.0.1:5175/oauth');
    set('http://localhost:5175/oauth', 'development');
    assert.equal(stravaOAuthBase(), 'http://localhost:5175/oauth');
    set('http://127.0.0.1:5175/oauth', 'production');
    assert.equal(stravaOAuthBase(), 'https://www.strava.com/oauth');
    set('https://evil.example/oauth', 'development');
    assert.equal(stravaOAuthBase(), 'https://www.strava.com/oauth');
    set('http://127.0.0.1.evil.example:5175/oauth', 'development');
    assert.equal(stravaOAuthBase(), 'https://www.strava.com/oauth');
    set(undefined, 'development');
    assert.equal(stravaOAuthBase(), 'https://www.strava.com/oauth');
  } finally {
    if (saved.base === undefined) delete process.env.STRAVA_OAUTH_BASE_URL; else process.env.STRAVA_OAUTH_BASE_URL = saved.base;
    (process.env as Record<string, string | undefined>).NODE_ENV = saved.env;
  }
});
