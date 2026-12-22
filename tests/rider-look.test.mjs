import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { defaultLook, isAvailableLook, readLook } from '../lib/ride/rider-look.ts';
import { createAccountService } from '../lib/account-service.ts';

test('only complete, available looks can be saved, and reads repair each part independently', () => {
  const custom = { ...defaultLook, body: 'female', socks: 'red', frontWheel: 'standard' };
  assert.ok(isAvailableLook(custom));
  assert.deepEqual(readLook(custom), custom);
  for (const bad of [null, [], 12, 'royal', {}, { ...custom, body: 'unknown' }, { socks: 'red' },
    { ...custom, jersey: ['red'] }, { ...custom, rearWheel: 'disc' }, { ...custom, userId: 7 }]) {
    assert.equal(isAvailableLook(bad), false);
  }
  assert.deepEqual(readLook(null), defaultLook);
  assert.deepEqual(readLook({ socks: 'red', rearWheel: 'disc', extra: true, jersey: 'unknown' }), { ...defaultLook, socks: 'red' });
});

test('account look reads and writes use the signed-in owner', async () => {
  const users = new Map([[4, { riderLook: { rearWheel: 'disc' } }], [5, { riderLook: { jersey: 'sky' } }]]);
  const service = createAccountService({ db: { user: {
    findUnique: ({ where }) => users.get(where.id),
    update: ({ where, data }) => users.set(where.id, data),
  } } });
  assert.deepEqual((await service.getAccount(4)).riderLook, defaultLook);
  const look = { ...defaultLook, frame: 'white' };
  await service.saveRiderLook(4, look);
  assert.deepEqual((await service.getAccount(4)).riderLook, look);
  assert.equal((await service.getAccount(5)).riderLook.jersey, 'sky');
});

test('PUT checks auth and rejects malformed, incomplete, locked and extra fields before any write', async () => {
  // Run the real route, auth guard and account service with just the session and database replaced.
  const { outputFiles } = await build({
    entryPoints: ['app/api/account/rider-look/route.ts'], bundle: true, write: false, format: 'cjs', packages: 'external',
    plugins: [{
      name: 'look-fixtures',
      setup({ onResolve, onLoad }) {
        onResolve({ filter: /^(@\/auth|\.\/prisma\.ts)$/ }, ({ path }) => ({ path, namespace: 'fixture' }));
        onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
          contents: path === '@/auth' ? 'export const auth = getSession' : 'export const prisma = database',
        }));
      },
    }],
  });
  let session;
  const writes = [];
  const bundle = { exports: {} };
  new Function('require', 'module', 'exports', 'getSession', 'database', outputFiles[0].text)(
    createRequire(import.meta.url), bundle, bundle.exports, () => session, { user: { update: args => writes.push(args) } },
  );
  const put = async body => (await bundle.exports.PUT(new Request('http://localhost/api/account/rider-look', {
    method: 'PUT', body: JSON.stringify(body),
  }))).status;
  assert.equal(await put(defaultLook), 401);
  session = { user: { id: '9', email: 'mara@demo.local', sessionVersion: 0 } };
  for (const input of [undefined, [], {}, { ...defaultLook, rearWheel: 'disc' }, { ...defaultLook, userId: 4 }]) {
    assert.equal(await put(input), 400);
  }
  assert.deepEqual(writes, []);
  assert.equal(await put(defaultLook), 200);
  assert.deepEqual(writes[0].where, { id: 9 });
  assert.deepEqual(writes[0].data, { riderLook: defaultLook });
});
