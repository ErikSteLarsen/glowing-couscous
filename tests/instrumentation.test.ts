import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestError } from '../instrumentation.ts';

test('server error logs keep the route template and drop messages, paths and headers', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => { lines.push(line); });
  const error = Object.assign(new Error('duplicate key for friend@example.test'), { code: 'P2002', digest: '123' });
  await onRequestError(error, { path: '/share/secret-token?x=1', method: 'GET', headers: { cookie: 'session=abc' } }, { routerKind: 'App Router', routePath: '/share/[token]', routeType: 'render', renderSource: 'server-rendering', revalidateReason: undefined } as never);
  const logged = JSON.parse(lines[0]);
  assert.equal(logged.routePath, '/share/[token]');
  assert.equal(logged.code, 'P2002');
  assert.equal(logged.digest, '123');
  assert.doesNotMatch(lines[0], /secret-token|friend@example|session=abc/);
});
