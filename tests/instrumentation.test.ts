import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { NextRequest } from 'next/server.js';
import { onRequestError } from '../instrumentation.ts';
import { logRideSaveFailure } from '../lib/ride-save-log.ts';

test('server error logs keep the route template and drop messages, paths and headers', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => { lines.push(line); });
  const error = Object.assign(new Error('duplicate key for friend@example.test'), { code: 'P2002', digest: '123' });
  await onRequestError(error, { path: '/athlete/session/42?x=secret-token', method: 'GET', headers: { cookie: 'session=abc' } }, { routerKind: 'App Router', routePath: '/athlete/session/[sessionId]', routeType: 'render', renderSource: 'server-rendering', revalidateReason: undefined } as never);
  const logged = JSON.parse(lines[0]);
  assert.equal(logged.routePath, '/athlete/session/[sessionId]');
  assert.equal(logged.code, 'P2002');
  assert.equal(logged.digest, '123');
  assert.doesNotMatch(lines[0], /secret-token|friend@example|session=abc/);
});

test('both server logs keep stack frames and no line of a multi-line message', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => { lines.push(line); });
  const message = 'Invalid `create()` invocation:\n  title: "Morning ride"\n    at friend@example.test (home:12:34)\nbad value';
  // Prisma renames its errors, so the stack's header need not match the name the error has when it is logged.
  const renamed = Object.assign(new Error(message), { name: 'PrismaClientValidationError' });
  // A message changed after the stack was captured can no longer be cut off, so only the frame shape protects it.
  const changed = new Error('Morning ride\n    at friend@example.test');
  changed.message = 'replaced';
  for (const error of [new Error(message), renamed, changed]) {
    lines.length = 0;
    logRideSaveFailure(error, { step: 'close-draft' });
    await onRequestError(error, { path: '/', method: 'GET', headers: {} }, { routePath: '/', routeType: 'route' } as never);
    assert.equal(lines.length, 2);
    for (const line of lines) {
      assert.doesNotMatch(line, /Morning ride|friend@example|bad value|invocation/);
      const { frames } = JSON.parse(line);
      assert.ok(frames.length >= 1 && frames.length <= 7);
      assert.match(frames[0], /^at .*instrumentation\.test\.ts:\d+:\d+/);
    }
  }
  lines.length = 0;
  for (const value of ['Morning ride', null, { code: 7, stack: 'at friend@example.test:1:2' }]) {
    logRideSaveFailure(value, { step: 'close-draft' });
    await onRequestError(value, { path: '/', method: 'GET', headers: {} }, { routePath: '/', routeType: 'route' } as never);
  }
  assert.equal(lines.length, 6);
  for (const line of lines) {
    assert.equal(JSON.parse(line).frames, undefined);
    assert.doesNotMatch(line, /Morning ride|friend@example/);
  }
});

/** A real route handler with its sign-in and services replaced; `fail` is what the service throws. */
async function loadRoute(entry: string, fail: Error) {
  const stubs: Record<string, string> = {
    '@/lib/api-auth': 'export const requireSignedInUser = async () => ({ user: { id: 1 } });',
    '@/lib/auth-session': 'export const getCurrentUser = async () => ({ id: 1 });',
    '@/lib/ride-draft-service': 'export const rideDraftService = { append: failing, remove: failing, save: failing };',
    '@/lib/activity-import-service': 'export const activityImportService = { importForUser: failing };',
    '@/lib/athlete-service': 'export const athleteService = {};',
    '@/lib/request-time-zone': "export const getRequestTimeZone = async () => 'UTC';",
    '@/lib/ride/ride-draft': `export const RIDE_DRAFT_ACCOUNT_HEADER = 'x-ride-athlete'; export const RIDE_DRAFT_MAX_BYTES = 100;
      export const fromAccountPage = () => true; export const decodeRows = () => true; export const parseRideDraftWrite = () => ({ ok: true, value: {} });`,
  };
  const { outputFiles } = await build({
    entryPoints: [entry], bundle: true, write: false, format: 'cjs', packages: 'external',
    plugins: [{
      name: 'route-fixtures',
      setup({ onResolve, onLoad }) {
        onResolve({ filter: /^@\/lib\// }, ({ path }) => path in stubs ? { path, namespace: 'fixture' } : undefined);
        onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path] }));
      },
    }],
  });
  const bundle = { exports: {} as Record<string, (request: unknown, context: unknown) => Promise<Response>> };
  new Function('require', 'module', 'exports', 'failing', outputFiles[0].text)(
    createRequire(import.meta.url), bundle, bundle.exports, async () => { throw fail; },
  );
  return bundle.exports;
}

test('a caught ride save or copy failure logs one event without the error message', async (t) => {
  const lines: string[] = [];
  t.mock.method(console, 'error', (line: string) => { lines.push(line); });
  const failure = Object.assign(new Error('value too long for "Morning ride" by friend@example.test'), { name: 'PrismaClientKnownRequestError', code: 'P2000' });
  const context = { params: Promise.resolve({ startedAtMs: '1780000000000' }) };
  const request = (method: string) => new NextRequest('http://localhost/ride', { method, ...(method === 'DELETE' ? {} : { body: '{}' }) });
  for (const [method, routePath] of [
    ['PUT', '/api/athlete/ride-drafts/[startedAtMs]'],
    ['DELETE', '/api/athlete/ride-drafts/[startedAtMs]'],
    ['POST', '/api/athlete/ride-drafts/[startedAtMs]/save'],
  ]) {
    lines.length = 0;
    const route = await loadRoute(`app${routePath}/route.ts`, failure);
    assert.equal((await route[method](request(method), context)).status, 500);
    assert.equal(lines.length, 1, `${method} ${routePath}`);
    const { frames, ...logged } = JSON.parse(lines[0]);
    assert.deepEqual(logged, { event: 'ride_save_failed', name: 'PrismaClientKnownRequestError', code: 'P2000', method, routePath });
    assert.match(frames[0], /^at .*instrumentation\.test\.ts:\d+:\d+/);
    assert.doesNotMatch(lines[0], /Morning ride|friend@example/);
  }
  // The importer's route catches nothing, so `onRequestError` logs its failures and it must not log them itself.
  lines.length = 0;
  const imports = await loadRoute('app/api/activity-imports/route.ts', failure);
  await assert.rejects(imports.POST(request('POST'), undefined), failure);
  assert.deepEqual(lines, []);
});
