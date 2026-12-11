import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { parseCheckpoint, serializeCheckpoint } from '../lib/ride/checkpoint-codec.ts';
import { downloadRideBackup } from '../lib/ride/recording-store.ts';

test('a historical v1 checkpoint upgrades to one workout segment and clears pending readings', async () => {
  const json = await readFile(new URL('./fixtures/ride-checkpoint-v1.json', import.meta.url), 'utf8');
  const historical = JSON.parse(json);

  assert.deepEqual(parseCheckpoint(json), {
    savedAtMs: 1730000003000,
    recording: {
      ...historical.recording,
      version: 2,
      freeWatts: 150,
      freeTrainerMode: 'erg',
      freeGradePct: 0,
      segments: [{
        kind: 'workout',
        sessionId: 17,
        title: 'Evening intervals',
        planSignature: '[["interval:1",60]]',
        startSec: 0,
        endSec: 2,
      }],
      pending: { power: [0, 0], hr: [0, 0], cad: [0, 0], spd: [0, 0] },
    },
  });
});

test('a historical v2 checkpoint preserves its recording and downloaded backup envelope', async (t) => {
  const json = await readFile(new URL('./fixtures/ride-checkpoint-v2.json', import.meta.url), 'utf8');
  const historical = JSON.parse(json);
  const checkpoint = parseCheckpoint(json);
  const upgraded = { ...historical, recording: { ...historical.recording, freeTrainerMode: 'erg', freeGradePct: 0 } };
  assert.deepEqual(checkpoint, { savedAtMs: upgraded.savedAtMs, recording: upgraded.recording });
  assert.ok(checkpoint);

  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: historical.savedAtMs });
  const link = { href: '', download: '', click: t.mock.fn(), remove() {} };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => link, body: { appendChild() {} } },
  });
  t.after(() => Reflect.deleteProperty(globalThis, 'document'));

  downloadRideBackup(checkpoint.recording);
  assert.equal(link.click.mock.callCount(), 1);
  assert.match(link.download, /^tempobuilder-ride-free-.*\.json$/);
  const backup = resolveObjectURL(link.href);
  assert.ok(backup);
  assert.equal(backup.type, 'application/json');
  assert.deepEqual(JSON.parse(await backup.text()), upgraded);
  t.mock.timers.tick(1000);
});

test('v2 checkpoints upgrade No ERG and round-trip Incline with its grade', async () => {
  const json = await readFile(new URL('./fixtures/ride-checkpoint-v2.json', import.meta.url), 'utf8');
  const historical = JSON.parse(json);
  historical.recording.ergEnabled = false;
  const checkpoint = parseCheckpoint(JSON.stringify(historical));
  assert.ok(checkpoint);
  assert.equal(checkpoint.recording.freeTrainerMode, 'free');
  assert.equal(checkpoint.recording.freeGradePct, 0);

  const incline = { ...checkpoint.recording, freeTrainerMode: 'incline', freeGradePct: -3.5 } as const;
  assert.deepEqual(parseCheckpoint(serializeCheckpoint(incline, checkpoint.savedAtMs)), { ...checkpoint, recording: incline });
  for (const grade of [-5.5, 20.5, 3.25]) {
    assert.equal(parseCheckpoint(serializeCheckpoint({ ...incline, freeGradePct: grade }, checkpoint.savedAtMs)), null);
  }
});
