import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { registerHooks } from 'node:module';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import { NextRequest } from 'next/server.js';

// Runs the real Auth.js Google callback with Google's endpoints faked, to prove that a
// signed-in user's Connect Google links to that user (the adapter must find the
// session's string `sub` in the integer User table).
process.env.AUTH_SECRET = 'test-auth-google-link-secret';
process.env.AUTH_URL = 'http://localhost:3100';
process.env.AUTH_GOOGLE_ID = 'client.apps.googleusercontent.com';
process.env.AUTH_GOOGLE_SECRET = 'client-secret';

const user = { id: 5, role: 'ATHLETE', name: 'Erik', email: 'owner@example.test', passwordHash: 'hash', sessionVersion: 2, emailVerified: null, image: null };
const linked = [];
const prisma = {
  user: {
    async findFirst() { return { ...user }; },
    async findUnique({ where }) { return where.id === user.id || where.email === user.email ? { ...user } : null; },
  },
  account: {
    async findUnique() { return linked.length ? { ...linked[0], user: { ...user } } : null; },
    async create({ data }) { linked.push(data); return data; },
  },
  async $transaction(work) { return work(prisma); },
  async $queryRaw(query) {
    return query.join(' ').includes('FOR UPDATE') ? [{ sessionVersion: user.sessionVersion }] : [{ count: 1 }];
  },
  async $executeRaw() { return 0; },
};
globalThis.prisma = prisma;
const hook = registerHooks({
  resolve(specifier, context, resolve) {
    if (specifier.startsWith('@/')) return resolve(new URL('../' + specifier.slice(2) + '.ts', import.meta.url).href, context);
    if (['next/server', 'next/headers', 'next/navigation'].includes(specifier)) return resolve(specifier + '.js', context);
    if (specifier.endsWith('/_request-body')) return resolve(specifier + '.ts', context);
    return resolve(specifier, context);
  },
});
const { GET, POST } = await import('../app/api/auth/[...nextauth]/route.ts');
const { loadOAuthSessionUser } = await import('../lib/auth-session-identity.ts');
hook.deregister();
delete globalThis.prisma;

const request = (path, init) => new NextRequest(new URL('/api/auth/' + path, process.env.AUTH_URL), init);
const cookieJar = new Map();
const keep = (response) => { for (const c of response.headers.getSetCookie()) { const [pair] = c.split(';'); const i = pair.indexOf('='); cookieJar.set(pair.slice(0, i), pair.slice(i + 1)); } return response; };
const cookies = () => [...cookieJar].filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('; ');

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
function idToken(claims) {
  const body = `${b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' })}.${b64(claims)}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(privateKey).toString('base64url')}`;
}

test('the OAuth session lookup requires the current account session version', async () => {
  const token = { sub: String(user.id), userId: user.id, sessionVersion: user.sessionVersion };
  assert.equal((await loadOAuthSessionUser(token.sub, token))?.id, user.id);
  assert.equal(await loadOAuthSessionUser(token.sub, { ...token, sessionVersion: token.sessionVersion - 1 }), null);
  assert.equal(await loadOAuthSessionUser(token.sub, { ...token, sessionVersion: undefined }), null);
  assert.equal(await loadOAuthSessionUser(token.sub, { ...token, userId: user.id + 1 }), null);
  assert.equal(await loadOAuthSessionUser(token.sub, null), null);
});

test('Connect Google while signed in links Google to the signed-in account', async (t) => {
  t.mock.method(bcrypt, 'compare', async () => true);
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    const json = (body) => new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    if (url === 'https://accounts.google.com/.well-known/openid-configuration') {
      return json({ issuer: 'https://accounts.google.com', authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth', token_endpoint: 'https://oauth2.googleapis.com/token', jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs', userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo', id_token_signing_alg_values_supported: ['RS256'] });
    }
    if (url === 'https://www.googleapis.com/oauth2/v3/certs') return json({ keys: [jwk] });
    if (url === 'https://oauth2.googleapis.com/token') {
      const now = Math.floor(Date.now() / 1000);
      return json({ access_token: 'at', token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile', id_token: idToken({ iss: 'https://accounts.google.com', aud: process.env.AUTH_GOOGLE_ID, sub: 'google-123', email: 'someone@gmail.test', email_verified: true, name: 'Erik G', iat: now, exp: now + 3600 }) });
    }
    return realFetch(input, init);
  });

  // 1. Sign in with the password.
  let csrfToken = (await keep(await GET(request('csrf'))).json()).csrfToken;
  const signedIn = keep(await POST(request('callback/credentials', { method: 'POST', headers: { cookie: cookies() }, body: new URLSearchParams({ email: user.email, password: 'pw', csrfToken }) })));
  assert.equal(signedIn.status, 302);

  // 2. Start Google from inside the account.
  csrfToken = (await keep(await GET(request('csrf', { headers: { cookie: cookies() } }))).json()).csrfToken;
  const start = keep(await POST(request('signin/google', { method: 'POST', headers: { cookie: cookies(), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrfToken, callbackUrl: '/profile' }) })));
  const authorize = new URL(start.headers.get('location'));
  assert.equal(authorize.host, 'accounts.google.com');

  // 3. Google returns to the callback.
  const done = keep(await GET(request(`callback/google?code=abc&state=${authorize.searchParams.get('state')}`, { headers: { cookie: cookies() } })));
  assert.equal(done.status, 302);
  assert.doesNotMatch(done.headers.get('location'), /error=/, done.headers.get('location'));
  assert.equal(linked.length, 1);
  assert.equal(linked[0].userId, user.id);
  assert.equal(linked[0].provider, 'google');
  assert.equal(linked[0].providerAccountId, 'google-123');
});
