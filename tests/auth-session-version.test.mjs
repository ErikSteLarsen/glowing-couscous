import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server.js';
import { isAdminEmail } from '../lib/admin.ts';

process.env.AUTH_SECRET = 'test-auth-session-version-secret';
process.env.AUTH_URL = 'http://localhost:3100';
const prisma = {
  user: { async findFirst() {}, async findUnique() {} },
  // Sign-in attempt counters (lib/auth-rate-limit.ts); always within the limit here.
  async $queryRaw() { return [{ count: 1 }]; },
  async $executeRaw() { return 0; },
};
globalThis.prisma = prisma;

const hook = registerHooks({
  resolve(specifier, context, resolve) {
    if (specifier.startsWith('@/')) {
      return resolve(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    }
    if (['next/server', 'next/headers', 'next/navigation'].includes(specifier)) {
      return resolve(specifier + '.js', context);
    }
    if (specifier.endsWith('/_request-body')) return resolve(specifier + '.ts', context);
    return resolve(specifier, context);
  },
});
const { GET, POST } = await import('../app/api/auth/[...nextauth]/route.ts');
hook.deregister();
delete globalThis.prisma;

function request(path, init) {
  return new NextRequest(new URL('/api/auth/' + path, process.env.AUTH_URL), init);
}

function cookiesFrom(response) {
  return response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ');
}

test('credential sign-in retains the session version of the password it verified', async (t) => {
  const user = {
    id: 12, role: 'ATHLETE', name: 'Rider', email: 'rider@example.test',
    passwordHash: 'fixture-password-hash', sessionVersion: 0,
  };
  let resetDuringComparison = false;
  t.mock.method(prisma.user, 'findFirst', async () => ({ ...user }));
  t.mock.method(prisma.user, 'findUnique', async () => ({ ...user }));
  t.mock.method(bcrypt, 'compare', async () => {
    if (resetDuringComparison) user.sessionVersion++;
    return true;
  });

  async function signIn() {
    const csrf = await GET(request('csrf'));
    const { csrfToken } = await csrf.json();
    const result = await POST(request('callback/credentials', {
      method: 'POST',
      headers: { cookie: cookiesFrom(csrf) },
      body: new URLSearchParams({ email: user.email, password: 'fixture-password', csrfToken }),
    }));
    assert.equal(result.status, 302);
    return cookiesFrom(result);
  }

  async function readSession(cookie) {
    const response = await GET(request('session', { headers: { cookie } }));
    return response.json();
  }

  const current = await signIn();
  assert.equal((await readSession(current)).user.id, user.id);

  resetDuringComparison = true;
  const racing = await signIn();
  assert.equal((await readSession(racing))?.user?.id || null, null);
  assert.equal((await readSession(current))?.user?.id || null, null);
});

test('credential sign-in rejects an oversized form before passing it to Auth.js', async () => {
  const response = await POST(request('callback/credentials', {
    method: 'POST',
    body: new URLSearchParams({ padding: 'a'.repeat(16_384) }),
  }));
  assert.equal(response.status, 413);
});

test('throttled credential sign-in reports rate_limited without checking the password', async (t) => {
  t.mock.method(prisma, '$queryRaw', async () => [{ count: 1_000 }]);
  const findFirst = t.mock.method(prisma.user, 'findFirst', async () => null);
  const csrf = await GET(request('csrf'));
  const { csrfToken } = await csrf.json();
  const response = await POST(request('callback/credentials', {
    method: 'POST',
    headers: { cookie: cookiesFrom(csrf), 'X-Auth-Return-Redirect': '1' },
    body: new URLSearchParams({ email: 'nobody@example.test', password: 'fixture-password', csrfToken }),
  }));
  const { url } = await response.json();
  const params = new URL(url).searchParams;
  assert.equal(params.get('error'), 'CredentialsSignin');
  assert.equal(params.get('code'), 'rate_limited');
  assert.equal(findFirst.mock.callCount(), 0, 'the limit applies before any account lookup');
});

test('a credential change keeps only the session holding the signed rotation proof', async (t) => {
  const { signSessionRotation } = await import('../lib/auth-session-rotation.ts');
  const user = { id: 14, role: 'ATHLETE', name: 'Rider', email: 'rider@example.test', passwordHash: 'fixture-password-hash', sessionVersion: 3 };
  t.mock.method(prisma.user, 'findFirst', async () => ({ ...user }));
  t.mock.method(prisma.user, 'findUnique', async () => ({ ...user }));
  t.mock.method(bcrypt, 'compare', async () => true);

  async function signIn() {
    const csrf = await GET(request('csrf'));
    const { csrfToken } = await csrf.json();
    const result = await POST(request('callback/credentials', {
      method: 'POST',
      headers: { cookie: cookiesFrom(csrf) },
      body: new URLSearchParams({ email: user.email, password: 'fixture-password', csrfToken }),
    }));
    return `${cookiesFrom(csrf)}; ${cookiesFrom(result)}`;
  }
  async function update(cookie, data) {
    const csrfToken = decodeURIComponent(cookie.match(/authjs\.csrf-token=([^;]+)/)[1]).split('|')[0];
    const response = await POST(request('session', {
      method: 'POST',
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ csrfToken, data }),
    }));
    return { body: await response.json(), cookie: `${cookie}; ${cookiesFrom(response)}` };
  }

  const changing = await signIn();
  const other = await signIn();
  const adminEmail = user.email;
  user.email = 'updated-rider@example.test';
  const refreshed = await GET(request('session', { headers: { cookie: changing } }));
  const { user: currentIdentity } = await refreshed.json();
  assert.equal(currentIdentity.email, user.email, 'a current JWT uses the database email for authorization');
  assert.equal(isAdminEmail(currentIdentity.email, adminEmail), false);

  user.sessionVersion = 4;
  const forged = await update(other, { sessionRotation: '14.3.4.9999999999999.forged' });
  assert.equal(forged.body?.user?.id || null, null, 'a client cannot forge the proof');

  const kept = await update(changing, { sessionRotation: signSessionRotation({ userId: 14, from: 3, to: 4 }) });
  assert.equal(kept.body.user.id, 14);
  assert.equal(kept.body.user.sessionVersion, 4);
  assert.equal(kept.body.user.email, user.email);
  const expired = await GET(request('session', { headers: { cookie: other } }));
  assert.equal((await expired.json())?.user?.id ?? null, null);
  const replayed = await update(other, { sessionRotation: signSessionRotation({ userId: 15, from: 3, to: 4 }) });
  assert.equal(replayed.body?.user?.id || null, null, 'a proof for another account does not apply');
});
