import test from 'node:test';
import assert from 'node:assert/strict';
import { createCopyRequestKeys, type CopyKeyStore } from '../lib/community-copy-keys.ts';

function memoryStore(): CopyKeyStore {
  const values = new Map<string, string>();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); }, removeItem: key => { values.delete(key); } };
}

test('copy request keys repeat until a copy is confirmed, across reloads and entry points', () => {
  let next = 0;
  const newKey = () => `key-${++next}`;
  const store = memoryStore();
  const page = createCopyRequestKeys('workout', { newKey, store });
  assert.equal(page.keyFor(4), 'key-1');
  assert.equal(page.keyFor(4), 'key-1', 'a retry or double submit reuses the key');
  const reloaded = createCopyRequestKeys('workout', { newKey, store });
  assert.equal(reloaded.keyFor(4), 'key-1', 'a reload or the detail page reuses the pending key');
  assert.equal(createCopyRequestKeys('plan', { newKey, store }).keyFor(4), 'key-2', 'plans and workouts have separate keys');
  reloaded.copied(4, 'stale-key');
  assert.equal(page.keyFor(4), 'key-1', 'only the confirmed key is cleared');
  reloaded.copied(4, 'key-1');
  assert.equal(createCopyRequestKeys('workout', { newKey, store }).keyFor(4), 'key-3', 'a deliberate second copy gets a new key');
});

test('copy request keys still work for one page when storage is unavailable', () => {
  let next = 0;
  const broken: CopyKeyStore = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  const keys = createCopyRequestKeys('plan', { newKey: () => `key-${++next}`, store: broken });
  assert.equal(keys.keyFor(1), 'key-1');
  assert.equal(keys.keyFor(1), 'key-1');
  keys.copied(1, 'key-1');
  assert.equal(keys.keyFor(1), 'key-2');
});
