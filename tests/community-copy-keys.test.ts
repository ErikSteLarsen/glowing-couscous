import test from 'node:test';
import assert from 'node:assert/strict';
import { createCopyRequestKeys } from '../lib/community-copy-keys.ts';

test('copy request keys repeat for a retry and change after a successful copy', () => {
  let next = 0;
  const keys = createCopyRequestKeys(() => `key-${++next}`);
  assert.equal(keys.keyFor(4), 'key-1');
  assert.equal(keys.keyFor(4), 'key-1', 'a retry or double submit reuses the key');
  assert.equal(keys.keyFor(5), 'key-2');
  keys.copied(4);
  assert.equal(keys.keyFor(4), 'key-3', 'a deliberate second copy gets a new key');
});
