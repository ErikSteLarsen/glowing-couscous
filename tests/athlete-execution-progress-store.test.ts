import assert from 'node:assert/strict';
import test from 'node:test';
import { clearExecutionProgress, executionProgressKey, getExecutionProgress, saveExecutionProgress } from '../lib/athlete-execution-progress-store.ts';

test('live progress keeps the latest snapshot when storage rejects writes but allows reads', (t) => {
  const key = executionProgressKey(7);
  const storage = new Map([[key, 'earlier snapshot']]);
  let quotaExceeded = true;
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem(key: string, value: string) {
      if (quotaExceeded) throw new DOMException('Storage full', 'QuotaExceededError');
      storage.set(key, value);
    },
    removeItem: (key: string) => storage.delete(key),
  };
  for (const [name, value] of Object.entries({ localStorage, window: new EventTarget() })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  saveExecutionProgress(key, 'current snapshot');
  assert.equal(getExecutionProgress(key), 'current snapshot');
  assert.equal(storage.get(key), 'earlier snapshot');

  quotaExceeded = false;
  saveExecutionProgress(key, 'persisted snapshot');
  assert.equal(getExecutionProgress(key), 'persisted snapshot');
  assert.equal(storage.get(key), 'persisted snapshot');

  quotaExceeded = true;
  saveExecutionProgress(key, 'unsaved snapshot');
  clearExecutionProgress(key);
  assert.equal(getExecutionProgress(key), null);
});
