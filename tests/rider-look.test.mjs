import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { defaultLook, hairstyles, isRiderLook, palettes, readLook } from '../lib/ride/rider-look.ts';

test('only complete, known looks can be saved, and reads repair each part independently', () => {
  const custom = { ...defaultLook, body: 'female', shoes: 'red', frontWheel: 'standard' };
  assert.ok(isRiderLook(custom));
  assert.deepEqual(readLook(custom), custom);
  for (const bad of [null, [], 12, 'royal', {}, { ...custom, body: 'unknown' }, { shoes: 'red' },
    { ...custom, jersey: ['red'] }, { ...custom, frontWheel: 'disc' }, { ...custom, userId: 7 }]) {
    assert.equal(isRiderLook(bad), false);
  }
  assert.deepEqual(readLook(null), defaultLook);
  for (const { id } of hairstyles) assert.equal(readLook({ ...custom, hair: id }).hair, id);
  // Looks saved before hairstyles existed keep everything and get the braid they had.
  const { hair: _, ...older } = custom;
  assert.deepEqual(readLook(older), { ...custom, hair: 'braid' });
  assert.deepEqual(readLook({ shoes: 'red', frontWheel: 'disc', extra: true, jersey: 'unknown' }), { ...defaultLook, shoes: 'red' });
});

test('socks are always white, including looks saved with another color', () => {
  for (const { id } of palettes.socks) {
    const look = { ...defaultLook, jersey: 'red', socks: id };
    assert.equal(isRiderLook(look), id === 'white');
    assert.deepEqual(readLook(look), { ...look, socks: 'white' });
  }
});

test('PUT checks auth and rejects malformed, incomplete, unknown and extra fields before any write', async () => {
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
    createRequire(import.meta.url), bundle, bundle.exports, () => session, { $executeRaw: (_sql, ...values) => writes.push(values) },
  );
  const put = async body => (await bundle.exports.PUT(new Request('http://localhost/api/account/rider-look', {
    method: 'PUT', body: JSON.stringify(body),
  }))).status;
  const valid = { userId: 9, look: defaultLook };
  assert.equal(await put(valid), 401);
  session = { user: { id: '9', email: 'mara@demo.local', sessionVersion: 0 } };
  for (const input of [undefined, [], {}, defaultLook, { ...valid, extra: true }, { ...valid, userId: '9' }]) {
    assert.equal(await put(input), 400);
  }
  for (const look of [{}, { ...defaultLook, frontWheel: 'disc' }, { ...defaultLook, userId: 4 }]) {
    assert.equal(await put({ ...valid, look }), 400);
  }
  assert.equal(await put({ ...valid, userId: 4 }), 409, 'another account opened the editor');
  assert.deepEqual(writes, []);
  assert.equal(await put(valid), 200);
  assert.deepEqual(writes, [[JSON.stringify(defaultLook), 9]]);
});
