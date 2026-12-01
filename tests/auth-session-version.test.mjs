import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server.js';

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
