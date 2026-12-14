import assert from 'node:assert/strict';
import test from 'node:test';
import { wattColor, wattZone } from '../lib/power-zone.ts';

test('power zones use the unrounded FTP ratio, including exact boundaries', () => {
  assert.deepEqual([0, 129, 130, 149, 150, 179, 180, 209, 210, 500].map(w => wattZone(w, 200)),
    [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(wattZone(242, 270), 3);
  assert.equal(wattZone(243, 270), 4);
});

test('unavailable watts and missing or invalid FTP remain neutral', () => {
  for (const missing of [null, undefined, -1, NaN, Infinity]) {
    assert.equal(wattZone(missing, 200), null);
    assert.equal(wattZone(100, missing), null);
  }
  assert.equal(wattZone(100, 0), null);
});

test('recorded bars and their displayed whole watts use the same zone', () => {
  assert.equal(wattColor(129.49, 200), 'var(--color-zone-1)');
  assert.equal(wattColor(129.5, 200), 'var(--color-zone-2)');
  assert.equal(wattColor(210, null), 'var(--text-muted)');
});
