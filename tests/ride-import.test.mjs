import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { REAL_ROUTES } from '../lib/ride/real-routes.ts';

const { rides, files } = JSON.parse(readFileSync('lib/ride/rides.lock.json', 'utf8'));

test('imported rides are exactly what the map project made', () => {
  assert.deepEqual(Object.keys(REAL_ROUTES), rides);
  const edited = Object.entries(files).filter(([file, sum]) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16) !== sum);
  assert.deepEqual(edited.map(([file]) => file), [], 'change these in the map project, then run pnpm ride:import');
});
