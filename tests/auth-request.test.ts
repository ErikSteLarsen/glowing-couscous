import assert from 'node:assert/strict';
import test from 'node:test';
import { isCrossOriginApiMutation } from '../lib/auth-request.ts';

const origin = 'https://tempo.example.test';
const host = 'tempo.example.test';

test('browser API mutations require same-origin provenance when available', () => {
  const check = (headers: Record<string, string>) => isCrossOriginApiMutation({ method: 'POST', headers: new Headers({ host, ...headers }) });
  assert.equal(check({ Origin: origin, 'Sec-Fetch-Site': 'same-origin' }), false);
  assert.equal(check({ Origin: 'https://sibling.example.test', 'Sec-Fetch-Site': 'same-site' }), true);
  assert.equal(check({ 'Sec-Fetch-Site': 'same-site' }), true);
  assert.equal(check({ 'Sec-Fetch-Site': 'cross-site' }), true);
  assert.equal(check({ Origin: 'null' }), true);
  assert.equal(check({ Origin: 'https://other.test' }), true);
  assert.equal(check({}), false);
});

test('the addressed host decides, so alternate hosts and proxies keep working', () => {
  const check = (headers: Record<string, string>) => isCrossOriginApiMutation({ method: 'POST', headers: new Headers(headers) });
  // Auth.js rewrites the request URL to AUTH_URL; the browser-facing host is what matters.
  assert.equal(check({ host: '127.0.0.1:3000', Origin: 'http://127.0.0.1:3000', 'Sec-Fetch-Site': 'same-origin' }), false);
  assert.equal(check({ host: 'internal:3000', 'x-forwarded-host': host, Origin: origin }), false);
  assert.equal(check({ host: 'internal:3000', 'x-forwarded-host': host, Origin: 'https://other.test' }), true);
});

test('cross-origin navigation and preflight are left to their individual routes', () => {
  const headers = new Headers({ 'Sec-Fetch-Site': 'cross-site' });
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    assert.equal(isCrossOriginApiMutation({ method, headers }), false);
  }
});
