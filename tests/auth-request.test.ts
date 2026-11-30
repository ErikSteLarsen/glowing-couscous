import assert from 'node:assert/strict';
import test from 'node:test';
import { isCrossOriginApiMutation } from '../lib/auth-request.ts';

const origin = 'https://tempo.example.test';

test('browser API mutations require same-origin provenance when available', () => {
  const check = (headers: HeadersInit) => isCrossOriginApiMutation({ method: 'POST', headers: new Headers(headers) }, origin);
  assert.equal(check({ Origin: origin, 'Sec-Fetch-Site': 'same-origin' }), false);
  assert.equal(check({ Origin: 'https://sibling.example.test', 'Sec-Fetch-Site': 'same-site' }), true);
  assert.equal(check({ 'Sec-Fetch-Site': 'cross-site' }), true);
  assert.equal(check({ Origin: 'null' }), true);
  assert.equal(check({ Origin: 'https://other.test' }), true);
  assert.equal(check({}), false);
});

test('cross-origin navigation and preflight are left to their individual routes', () => {
  const headers = new Headers({ 'Sec-Fetch-Site': 'cross-site' });
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    assert.equal(isCrossOriginApiMutation({ method, headers }, origin), false);
  }
});
