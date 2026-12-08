// getCurrentUser inside real React Server Component renders: each render is one request.
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { encode } from 'next-auth/jwt';

process.env.AUTH_SECRET = 'test-auth-session-request-secret';
process.env.AUTH_URL = 'http://localhost:3100';

const users = new Map();
let identityReads = 0;
globalThis.prisma = {
  user: {
    async findUnique({ where }) {
      identityReads++;
      await nextTurn();
      const user = users.get(where.id);
      return user ? { ...user } : null;
    },
  },
};
globalThis.requestHeaders = new AsyncLocalStorage();

// Next.js resolves React to these builds when it renders Server Components.
const compiled = (path) => import.meta.resolve('next/dist/compiled/' + path);
const serverBuilds = {
  react: compiled('react/react.react-server.js'),
  'next/dist/compiled/react': compiled('react/react.react-server.js'),
  'react-dom': compiled('react-dom/react-dom.react-server.js'),
  // auth() only reads headers here; sign-in actions import cookies but never run.
  'next/headers': 'data:text/javascript,export const headers = async () => globalThis.requestHeaders.getStore(); export const cookies = undefined;',
  'next/navigation': 'data:text/javascript,export const redirect = undefined;',
};
registerHooks({
  resolve(specifier, context, resolve) {
    if (Object.hasOwn(serverBuilds, specifier)) return { url: serverBuilds[specifier], shortCircuit: true };
    if (specifier.startsWith('@/')) {
      return resolve(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    }
    if (specifier === 'next/server') return resolve('next/server.js', context);
    return resolve(specifier, context);
  },
});
const { createElement } = await import('react');
const { renderToReadableStream } = (await import(compiled('react-server-dom-webpack/server.node.js'))).default;
const { getCurrentUser } = await import('../lib/auth-session.ts');

function account(id, name) {
  const user = { id, name, email: `${name.toLowerCase()}@example.test`, sessionVersion: 0 };
  users.set(id, user);
  return user;
}

async function requestFor(user) {
  if (!user) return new Headers();
  const token = await encode({
    salt: 'authjs.session-token',
    secret: process.env.AUTH_SECRET,
    token: { sub: String(user.id), userId: user.id, name: user.name, email: user.email, sessionVersion: user.sessionVersion },
  });
  return new Headers({ cookie: `authjs.session-token=${token}` });
}

// Like an app page: a layout, its page and its metadata each ask who is signed in.
function render(headers) {
  return globalThis.requestHeaders.run(headers, async () => {
    const seen = {};
    const errors = [];
    async function Reader({ name, children }) {
      seen[name] = await getCurrentUser();
      return children ?? null;
    }
    const tree = [
      createElement(Reader, { key: 'layout', name: 'layout' }, createElement(Reader, { name: 'page' })),
      createElement(Reader, { key: 'metadata', name: 'metadata' }),
    ];
    await new Response(renderToReadableStream(tree, {}, { onError: (error) => { errors.push(error); } })).text();
    assert.deepEqual(errors, []);
    return seen;
  });
}

const everywhere = (value) => ({ layout: value, page: value, metadata: value });
const principal = ({ id, name, email }) => ({ id, name, email });

test('a signed-out request has no user and reads no account', async () => {
  identityReads = 0;
  assert.deepEqual(await render(await requestFor(null)), everywhere(null));
  assert.equal(identityReads, 0);
});

test('one render checks the session once, however many components ask', async () => {
  const request = await requestFor(account(11, 'Once'));
  identityReads = 0;
  await render(request);
  assert.equal(identityReads, 1);
  await render(request);
  assert.equal(identityReads, 2);
});

test('a revoked session is signed out on the next request', async () => {
  const user = account(21, 'Mara');
  const request = await requestFor(user);
  assert.deepEqual(await render(request), everywhere(principal(user)));
  user.sessionVersion++;
  assert.deepEqual(await render(request), everywhere(null));
});

test('overlapping requests never share a user', async () => {
  const first = account(31, 'First');
  const second = account(32, 'Second');
  const [a, b, signedOut] = await Promise.all([
    render(await requestFor(first)),
    render(await requestFor(second)),
    render(await requestFor(null)),
  ]);
  assert.deepEqual(a, everywhere(principal(first)));
  assert.deepEqual(b, everywhere(principal(second)));
  assert.deepEqual(signedOut, everywhere(null));
});

test('outside a render, as in a route handler, every call checks the session again', async () => {
  const user = account(41, 'Handler');
  const request = await requestFor(user);
  identityReads = 0;
  await globalThis.requestHeaders.run(request, async () => {
    assert.deepEqual(await getCurrentUser(), principal(user));
    user.sessionVersion++;
    assert.equal(await getCurrentUser(), null);
  });
  assert.equal(identityReads, 2);
});
