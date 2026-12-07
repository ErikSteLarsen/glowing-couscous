import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import { parseCheckpoint } from '../lib/ride/checkpoint-codec.ts';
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
  assert.deepEqual(checkpoint, { savedAtMs: historical.savedAtMs, recording: historical.recording });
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
  assert.deepEqual(JSON.parse(await backup.text()), historical);
  t.mock.timers.tick(1000);
});
