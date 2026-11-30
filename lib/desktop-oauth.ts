import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

const providers = {
  google: {
    name: 'Google',
    origin: 'https://accounts.google.com',
    authorizePaths: ['/o/oauth2/v2/auth', '/o/oauth2/auth'],
    callbackPath: '/api/auth/callback/google',
    expiresIn: 15 * 60,
  },
  strava: {
    name: 'Strava',
    origin: 'https://www.strava.com',
    authorizePaths: ['/oauth/authorize'],
    callbackPath: '/api/strava/callback',
    expiresIn: 10 * 60,
  },
};

const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
};
const openAppScript = "addEventListener('load', () => { location.href = document.getElementById('open-app').href; });";
const scriptHash = createHash('sha256').update(openAppScript).digest('base64');

type Provider = keyof typeof providers;
const receiptParameter = 'desktop_receipt';
const receiptLifetimeMs = 2 * 60 * 1000;

function soleParameter(params: URLSearchParams, name: string) {
  return params.getAll(name).length === 1 ? params.get(name) || null : null;
}

function stateDigest(state: string) {
  return createHash('sha256').update(state).digest('base64url');
}

function receiptKey() {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  return secret ? Buffer.from(hkdfSync('sha256', secret, '', 'tempobuilder/desktop-oauth/v1', 32)) : null;
}

function sealCallback(url: URL, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(url.origin + url.pathname));
  const encrypted = Buffer.concat([cipher.update(`${Date.now() + receiptLifetimeMs}\n${url.search}`), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function unsealCallback(url: URL, receipt: string, key: Buffer) {
  if (!/^[\w-]{39,16384}$/.test(receipt)) return null;
  try {
    const bytes = Buffer.from(receipt, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(url.origin + url.pathname));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const text = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
    const split = text.indexOf('\n');
    if (split < 0 || Date.now() >= Number(text.slice(0, split))) return null;
    return text.slice(split + 1);
  } catch {
    return null;
  }
}

function marker(request: NextRequest, provider: Provider) {
  const secure = request.nextUrl.protocol === 'https:';
  return {
    name: `${secure ? '__Secure-' : ''}tempobuilder_desktop_${provider}`,
    path: providers[provider].callbackPath,
    secure,
    httpOnly: true,
    sameSite: 'lax' as const,
  };
}

export function startDesktopOAuth(request: NextRequest) {
  const target = soleParameter(request.nextUrl.searchParams, 'to');
  const authorization = target && URL.parse(target);
  if (authorization && !authorization.username && !authorization.password && !authorization.hash) {
    const params = authorization.searchParams;
    const state = soleParameter(params, 'state');
    const callback = soleParameter(params, 'redirect_uri');
    for (const provider of ['google', 'strava'] satisfies Provider[]) {
      const { origin, authorizePaths, callbackPath, expiresIn } = providers[provider];
      if (
        authorization.origin !== origin ||
        !authorizePaths.includes(authorization.pathname) ||
        callback !== new URL(callbackPath, request.nextUrl.origin).href ||
        soleParameter(params, 'response_type') !== 'code' ||
        !soleParameter(params, 'client_id') ||
        !state
      ) continue;
      if (provider === 'google' &&
        (soleParameter(params, 'code_challenge_method') !== 'S256' ||
          !soleParameter(params, 'code_challenge'))) continue;

      const response = NextResponse.redirect(authorization, { headers });
      response.cookies.set({ ...marker(request, provider), value: stateDigest(state), maxAge: expiresIn });
      return response;
    }
  }
  return new NextResponse('This sign-in link is invalid. Start again in TempoBuilder.', { status: 400, headers });
}

export function desktopOAuthReturn(request: NextRequest, provider: Provider) {
  const { nextUrl } = request;
  if (nextUrl.pathname !== providers[provider].callbackPath) return null;
  const cookie = marker(request, provider);
  const state = soleParameter(nextUrl.searchParams, 'state');
  const key = receiptKey();
  if (!key || !state || request.cookies.get(cookie.name)?.value !== stateDigest(state)) return null;

  const callback = new URL(nextUrl.origin + nextUrl.pathname);
  callback.searchParams.set(receiptParameter, sealCallback(nextUrl, key));
  const link = new URL('tempo-ride://oauth/');
  link.searchParams.set('url', callback.href);
  link.searchParams.set('flow', stateDigest(state));
  const name = providers[provider].name;
  const response = new NextResponse(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Back to TempoBuilder</title>
<style>
  :root { color-scheme: dark; background: #0e1010; color: #f8f9f7; font: 16px/1.5 system-ui, sans-serif }
  main { max-width: 27rem; margin: 15vh auto 0; padding: 1.5rem; text-align: center }
  h1 { margin: 0; font-size: 1.625rem; line-height: 1.2; letter-spacing: -.03em }
  p { margin: .75rem 0 1.25rem; color: #b5bdb7 }
  a { display: inline-block; border-radius: .5rem; padding: .625rem 1rem; background: #f7f8f5; color: #121413; font-weight: 650; text-decoration: none }
  a:hover { background: #e5e8e5 }
  a:focus-visible { outline: 2px solid #a9c5ff; outline-offset: 3px }
</style>
<main>
  <h1>Back to TempoBuilder</h1>
  <p>Return to the desktop app to finish with ${name}. You can close this tab afterward.</p>
  <a id="open-app" href="${link.href}">Open TempoBuilder</a>
</main>
<script>${openAppScript}</script>
</html>`, {
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': `default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
  response.cookies.set({ ...cookie, value: '', maxAge: 0 });
  return response;
}

// The original route still validates the browser's OAuth state and (for Google)
// PKCE cookies before exchanging the code. The receipt only transports its query.
export function restoreDesktopCallback(request: NextRequest, provider: Provider) {
  const url = new URL(request.url);
  if (url.pathname !== providers[provider].callbackPath || !url.searchParams.has(receiptParameter)) return request;
  const receipt = soleParameter(url.searchParams, receiptParameter);
  const key = receiptKey();
  const query = receipt && key && url.searchParams.size === 1 && unsealCallback(url, receipt, key);
  if (!query) return null;
  url.search = query;
  return new NextRequest(url, { headers: request.headers });
}

