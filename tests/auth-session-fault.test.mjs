// The real Auth.js handlers while the database is down. Auth.js answers a failed session check by
// deleting the session cookie, which would sign a rider out over a passing fault.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server.js';

process.env.AUTH_SECRET = 'test-auth-session-fault-secret';
process.env.AUTH_URL = 'http://localhost:3100';

const users = new Map();
let databaseDown = false;
function reachDatabase() {
  if (databaseDown) throw new Error('Database unavailable');
}
globalThis.prisma = {
  user: {
    async findUnique({ where }) {
      reachDatabase();
      const user = users.get(where.id);
      return user ? { ...user } : null;
    },
    async update({ where }) {
      reachDatabase();
      users.get(where.id).sessionVersion++;
      return { id: where.id };
    },
  },
};
let requestHeaders = new Headers();
globalThis.readRequestHeaders = () => requestHeaders;

const hook = registerHooks({
  resolve(specifier, context, resolve) {
    // auth() without arguments reads the request's headers, as in a page or a route handler.
    if (specifier === 'next/headers') {
      return { url: 'data:text/javascript,export const headers = async () => globalThis.readRequestHeaders(); export const cookies = undefined;', shortCircuit: true };
    }
    if (specifier.startsWith('@/')) return resolve(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    if (['next/server', 'next/navigation'].includes(specifier)) return resolve(specifier + '.js', context);
    if (specifier.endsWith('/_request-body')) return resolve(specifier + '.ts', context);
    return resolve(specifier, context);
  },
});
const { GET, POST } = await import('../app/api/auth/[...nextauth]/route.ts');
const { auth } = await import('../auth.ts');
const { requireSignedInUser } = await import('../lib/api-auth.ts');
const { accountService } = await import('../lib/account-service.ts');
hook.deregister();
delete globalThis.prisma;

const request = (path, init) => new NextRequest(new URL('/api/auth/' + path, process.env.AUTH_URL), init);

async function signedIn(id) {
  const user = { id, name: 'Rider', email: `rider${id}@example.test`, sessionVersion: 0 };
  users.set(id, user);
  const token = await encode({
    salt: 'authjs.session-token',
    secret: process.env.AUTH_SECRET,
    token: { sub: String(id), userId: id, name: user.name, email: user.email, sessionVersion: 0 },
  });
  return { user, cookie: `authjs.session-token=${token}` };
}

const sessionCookies = (response) => response.headers.getSetCookie().filter((cookie) => cookie.startsWith('authjs.session-token'));
const cleared = (response) => sessionCookies(response).some((cookie) => cookie.startsWith('authjs.session-token=;') && /Max-Age=0/i.test(cookie));
const readSession = (cookie) => GET(request('session', { headers: { cookie } }));

async function csrfFor(cookie) {
  const response = await GET(request('csrf'));
  const { csrfToken } = await response.json();
  return { csrfToken, cookie: [cookie, ...response.headers.getSetCookie().map((value) => value.split(';')[0])].join('; ') };
}

test('a database fault leaves the session cookie alone and grants nothing', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { user, cookie } = await signedIn(1);
  t.after(() => { databaseDown = false; });
  databaseDown = true;

  const response = await readSession(cookie);
  assert.deepEqual(sessionCookies(response), [], 'the browser keeps the cookie it has');
  assert.equal(await response.json(), null);

  const { csrfToken, cookie: withCsrf } = await csrfFor(cookie);
  const update = await POST(request('session', {
    method: 'POST',
    headers: { cookie: withCsrf, 'Content-Type': 'application/json' },
    body: JSON.stringify({ csrfToken, data: {} }),
  }));
  assert.deepEqual(sessionCookies(update), [], 'a client update() keeps it too');
  assert.equal(await update.json(), null);

  requestHeaders = new Headers({ cookie });
  assert.equal(await auth(), null, 'pages and routes see no session');
  const { user: principal, error } = await requireSignedInUser();
  assert.equal(principal, null);
  assert.equal(error.status, 401);

  databaseDown = false;
  const recovered = await readSession(cookie);
  assert.equal((await recovered.json()).user.id, user.id);
  assert.equal(cleared(recovered), false);
});

test('a revoked or deleted session is cleared and refused', async () => {
  for (const [id, revoke] of [[2, (user) => { user.sessionVersion++; }], [3, (user) => { users.delete(user.id); }]]) {
    const { user, cookie } = await signedIn(id);
    revoke(user);
    const response = await readSession(cookie);
    assert.equal(cleared(response), true);
    assert.equal(await response.json(), null);
    requestHeaders = new Headers({ cookie });
    assert.equal(await auth(), null);
  }
});

test('sign out everywhere still ends a session that lived through a fault', async (t) => {
  t.mock.method(console, 'error', () => {});
  const { user, cookie } = await signedIn(4);
  t.after(() => { databaseDown = false; });
  databaseDown = true;
  await readSession(cookie);
  databaseDown = false;

  await accountService.signOutEverywhere(user.id);
  const response = await readSession(cookie);
  assert.equal(cleared(response), true);
  assert.equal(await response.json(), null);
});

test('signing out clears the cookie even while the database is down', async (t) => {
  t.after(() => { databaseDown = false; });
  const { cookie } = await signedIn(5);
  const { csrfToken, cookie: withCsrf } = await csrfFor(cookie);
  databaseDown = true;
  const response = await POST(request('signout', {
    method: 'POST',
    headers: { cookie: withCsrf },
    body: new URLSearchParams({ csrfToken }),
  }));
  assert.equal(cleared(response), true);
});
