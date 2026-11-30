import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { NextRequest } from 'next/server.js';

const hook = registerHooks({
  resolve(specifier, context, resolve) {
    return resolve(specifier === 'next/server' ? 'next/server.js' : specifier, context);
  },
});
const { desktopOAuthReturn, restoreDesktopCallback, startDesktopOAuth } = await import('../lib/desktop-oauth.ts');
hook.deregister();

const site = 'https://tempo.example';
const verifierState = 'state-fixture';
const providerCode = 'code-fixture-private';
const providers = [
  ['google', 'https://accounts.google.com/o/oauth2/v2/auth', '/api/auth/callback/google'],
  ['strava', 'https://www.strava.com/oauth/authorize', '/api/strava/callback'],
];

function authorizationRequest(destination, callback) {
  const authorization = new URL(destination);
  authorization.search = new URLSearchParams({
    client_id: 'fixture',
    response_type: 'code',
    state: verifierState,
    redirect_uri: callback,
    code_challenge: 'challenge-fixture',
    code_challenge_method: 'S256',
  });
  return authorization;
}

function start(authorization) {
  const url = new URL('/api/desktop/oauth', site);
  url.searchParams.set('to', authorization.href);
  return startDesktopOAuth(new NextRequest(url));
}

test('the desktop start endpoint requires a known provider and its same-origin callback', () => {
  assert.equal(start(authorizationRequest(providers[0][1], 'https://other.example/api/auth/callback/google')).status, 400);
  assert.equal(start(authorizationRequest(providers[0][1], site + providers[1][2])).status, 400);
  assert.equal(start(authorizationRequest('https://other.example/o/oauth2/v2/auth', site + providers[0][2])).status, 400);
  const withoutPkce = authorizationRequest(providers[0][1], site + providers[0][2]);
  withoutPkce.searchParams.delete('code_challenge');
  assert.equal(start(withoutPkce).status, 400);
});

for (const [provider, authorization, path] of providers) {
  test(`${provider} relays only the marked browser callback through an encrypted, expiring receipt`, async (t) => {
    t.mock.method(Date, 'now', () => 1_000_000);
    const oldSecret = process.env.AUTH_SECRET;
    process.env.AUTH_SECRET = 'desktop-oauth-test-secret';
    t.after(() => {
      if (oldSecret === undefined) delete process.env.AUTH_SECRET;
      else process.env.AUTH_SECRET = oldSecret;
    });

    const callback = new URL(path, site);
    const result = start(authorizationRequest(authorization, callback.href));
    assert.equal(result.status, 307);
    const cookie = result.headers.get('set-cookie').split(';')[0];
    callback.search = new URLSearchParams({ state: verifierState, code: providerCode });

    const ordinary = new NextRequest(callback);
    assert.equal(desktopOAuthReturn(ordinary, provider), null);
    assert.equal(restoreDesktopCallback(ordinary, provider), ordinary);

    const wrongState = new URL(callback);
    wrongState.searchParams.set('state', 'another-flow');
    const headers = { cookie };
    assert.equal(desktopOAuthReturn(new NextRequest(wrongState, { headers }), provider), null);

    const relay = desktopOAuthReturn(new NextRequest(callback, { headers }), provider);
    assert.equal(relay.headers.get('referrer-policy'), 'no-referrer');
    const page = await relay.text();
    assert.ok(!page.includes(providerCode));
    assert.ok(!page.includes(verifierState));
    const href = /href="(tempo-ride:[^"]+)"/.exec(page)?.[1];
    const receipt = new URL(new URL(href).searchParams.get('url'));
    const desktop = new NextRequest(receipt, { headers: { cookie: 'app-session=fixture' } });
    const restored = restoreDesktopCallback(desktop, provider);
    assert.equal(restored.url, callback.href);
    assert.equal(restored.cookies.get('app-session').value, 'fixture');

    const otherOrigin = new URL(receipt.pathname + receipt.search, 'https://other.example');
    assert.equal(restoreDesktopCallback(new NextRequest(otherOrigin), provider), null);
    const tampered = new URL(receipt);
    const original = receipt.searchParams.get('desktop_receipt');
    tampered.searchParams.set('desktop_receipt', (original[0] === 'A' ? 'B' : 'A') + original.slice(1));
    assert.equal(restoreDesktopCallback(new NextRequest(tampered), provider), null);
    t.mock.method(Date, 'now', () => 1_121_000);
    assert.equal(restoreDesktopCallback(desktop, provider), null);
  });
}
