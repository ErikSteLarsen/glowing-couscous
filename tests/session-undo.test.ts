import test from 'node:test';
import assert from 'node:assert/strict';

import { openSessionUndo, sealSessionUndo } from '../lib/session-undo.ts';

test('an undo token opens only for the same account and before it expires', () => {
  const previous = process.env.AUTH_SECRET;
  process.env.AUTH_SECRET = 'test-secret-for-session-undo';
  try {
    const now = Date.UTC(2026, 11, 1, 8);
    const snapshot = { id: 41, title: 'Threshold', blocks: [{ id: 1, durationSec: 600 }] };
    const token = sealSessionUndo(7, snapshot, now);
    assert.ok(token);
    assert.deepEqual(openSessionUndo(7, token, now + 60_000), snapshot);
    assert.equal(openSessionUndo(8, token, now), null, 'another account');
    assert.equal(openSessionUndo(7, token, now + 16 * 60_000), null, 'expired');
    const tampered = `${token.slice(0, -2)}${token.endsWith('AA') ? 'BB' : 'AA'}`;
    assert.equal(openSessionUndo(7, tampered, now), null, 'tampered');
    assert.equal(openSessionUndo(7, 42, now), null, 'not a string');
  } finally {
    if (previous === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = previous;
  }
});
