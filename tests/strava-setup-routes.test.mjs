import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const { NextRequest } = require('next/server');
const origin = 'http://localhost:3000';
const state = 'fixture.12';
let connectionError;
const cookieValues = {
  tempobuilder_strava_oauth_state: state,
  tempobuilder_strava_return: 'setup',
};

const stubs = {
  '@/lib/auth-session': 'export const getCurrentUser = async () => ({ id: 12 });',
  'next/headers': 'export const cookies = async () => ({ get: (name) => ({ value: readCookie(name) }) });',
  '@/lib/strava-service': `
    export class StravaConnectionConflictError extends Error {}
    export const stravaOAuthBase = () => 'https://www.strava.com/oauth';
    export const stravaService = {
      connectAccount: async () => {
        if (connectionFailure() === 'conflict') throw new StravaConnectionConflictError();
        throw new Error('Provider unavailable');
      },
    };
  `,
};
const { outputFiles } = await build({
  entryPoints: ['app/api/strava/connect/route.ts', 'app/api/strava/callback/route.ts'],
  bundle: true,
  outdir: 'strava-setup-test',
  write: false,
  format: 'cjs',
  packages: 'external',
  plugins: [{
    name: 'strava-route-fixtures',
    setup({ onResolve, onLoad }) {
      onResolve({ filter: /.*/ }, ({ path }) => Object.hasOwn(stubs, path) ? { path, namespace: 'fixture' } : undefined);
      onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path] }));
    },
  }],
});

function route(action) {
  const bundle = { exports: {} };
  const output = outputFiles.find(({ path }) => path.endsWith(`/${action}/route.js`));
  new Function('require', 'module', 'exports', 'readCookie', 'connectionFailure', output.text)(
    require, bundle, bundle.exports, (name) => cookieValues[name], () => connectionError,
  );
  return bundle.exports.GET;
}

function assertSetupFailure(response, result) {
  assert.equal(response.status, 307);
  const location = new URL(response.headers.get('location'));
  assert.equal(location.origin, origin);
  assert.equal(location.pathname, '/athlete/setup/strava');
  assert.equal(location.searchParams.get('strava'), result);
}

test('Strava connect returns setup riders to Strava when provider configuration is missing', async (t) => {
  const env = ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET', 'STRAVA_TOKEN_ENCRYPTION_KEY'];
  const previous = env.map((key) => process.env[key]);
  t.after(() => env.forEach((key, index) => {
    if (previous[index] === undefined) delete process.env[key];
    else process.env[key] = previous[index];
  }));
  for (const key of env) delete process.env[key];

  const connect = route('connect');
  const response = await connect(new Request(`${origin}/api/strava/connect?returnTo=setup`));
  assert.equal(response.headers.get('location'), `${origin}/athlete/setup/strava?strava=error:unavailable`);
  assertSetupFailure(response, 'error:unavailable');
});

test('Strava callback returns setup riders to Strava after cancellation and failed authorization', async () => {
  const callback = route('callback');
  for (const [query, expected, failure] of [
    ['state=wrong', 'error:state'],
    ['desktop_receipt=invalid', 'error:state'],
    [`state=${state}&error=access_denied`, 'cancelled'],
    [`state=${state}`, 'error:authorization'],
    [`state=${state}&code=example`, 'error:account-linked', 'conflict'],
    [`state=${state}&code=example`, 'error:connect'],
  ]) {
    connectionError = failure;
    const response = await callback(new NextRequest(`${origin}/api/strava/callback?${query}`));
    assertSetupFailure(response, expected);
    assert.equal(response.cookies.get('tempobuilder_strava_return')?.maxAge, 0);
  }
});
