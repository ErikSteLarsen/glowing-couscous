import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server.js';

process.env.AUTH_SECRET = 'test-auth-session-version-secret';
process.env.AUTH_URL = 'http://localhost:3100';
const prisma = { user: { async findFirst() {}, async findUnique() {} } };
globalThis.prisma = prisma;

const hook = registerHooks({
  resolve(specifier, context, resolve) {
    if (specifier.startsWith('@/')) {
      return resolve(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    }
    if (['next/server', 'next/headers', 'next/navigation'].includes(specifier)) {
      return resolve(specifier + '.js', context);
    }
    return resolve(specifier, context);
  },
});
const { handlers } = await import('../auth.ts');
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
    const csrf = await handlers.GET(request('csrf'));
    const { csrfToken } = await csrf.json();
    const result = await handlers.POST(request('callback/credentials', {
      method: 'POST',
      headers: { cookie: cookiesFrom(csrf) },
      body: new URLSearchParams({ email: user.email, password: 'fixture-password', csrfToken }),
    }));
    assert.equal(result.status, 302);
    return cookiesFrom(result);
  }

  async function readSession(cookie) {
    const response = await handlers.GET(request('session', { headers: { cookie } }));
    return response.json();
  }

  const current = await signIn();
  assert.equal((await readSession(current)).user.id, user.id);

  resetDuringComparison = true;
  const racing = await signIn();
  assert.equal((await readSession(racing))?.user?.id || null, null);
  assert.equal((await readSession(current))?.user?.id || null, null);
});
