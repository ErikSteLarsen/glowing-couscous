import test from 'node:test';
import assert from 'node:assert/strict';

import { parsePrefsJson } from '../lib/overview-preferences.ts';

test('parsePrefsJson falls back to an empty object for malformed persisted data', () => {
  assert.deepEqual(parsePrefsJson('{invalid json'), {});
});
