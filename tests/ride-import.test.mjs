import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { REAL_ROUTES } from '../lib/ride/real-routes.ts';

const { rides, files } = JSON.parse(readFileSync('lib/ride/rides.lock.json', 'utf8'));

test('every real route has a local definition, scene, attribution and locked outputs', () => {
  assert.deepEqual(Object.keys(REAL_ROUTES), rides);
  for (const id of rides) {
    for (const file of [`lib/ride/loops/${id}.json`, `lib/ride/routes/${id}.ts`, `public/courses/${id}.json`]) assert.ok(files[file], file);
    const loop = JSON.parse(readFileSync(`lib/ride/loops/${id}.json`, 'utf8'));
    assert.equal(loop.id, id);
    assert.equal(loop.name, REAL_ROUTES[id].name);
    assert.ok(loop.legs.length && loop.area);
    assert.match(JSON.parse(readFileSync(`public/courses/${id}.json`, 'utf8')).credit, /OpenStreetMap contributors \(ODbL\)/);
  }
  const edited = Object.entries(files).filter(([file, sum]) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16) !== sum);
  assert.deepEqual(edited.map(([file]) => file), [], 'See docs/REAL-RIDES.md before changing generated files.');
});

test('authoring explains missing access, missing land and existing ids before writing', (t) => {
  const from = mkdtempSync(path.join(tmpdir(), 'no-map-'));
  t.after(() => rmSync(from, { recursive: true, force: true }));
  function rejects(args, expected) {
    const run = spawnSync(process.execPath, ['scripts/ride-import.mjs', '--from', from, '--make', 'unknown', '--km', '6', ...args], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, expected);
  }
  rejects([], /NORWAY_MAP/);
  mkdirSync(path.join(from, 'pipeline/norway_map'), { recursive: true });
  writeFileSync(path.join(from, 'pipeline/norway_map/export.py'), '');
  rejects([], /not mapped/);
  rejects(['--id', 'asker'], /already exists/);
  rejects(['--id', '../other'], /lowercase id/);
});
