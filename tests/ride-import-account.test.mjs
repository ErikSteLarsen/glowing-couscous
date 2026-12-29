import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';
import { RIDE_DRAFT_ACCOUNT_HEADER } from '../lib/ride/ride-draft.ts';

test('the import route refuses a different page account before saving, but accepts older tabs', async () => {
  const imports = [];
  const fixtures = {
    '@/lib/auth-session': { getCurrentUser: async () => ({ id: 7 }) },
    '@/lib/request-time-zone': { getRequestTimeZone: async () => 'UTC' },
    '@/lib/activity-import-service': { activityImportService: {
      importForUser: async (id) => { imports.push(id); return { ok: true, sessionId: 1 }; },
    } },
  };
  const { outputFiles } = await build({
    entryPoints: ['app/api/activity-imports/route.ts'], bundle: true, write: false, format: 'cjs',
    packages: 'external', external: Object.keys(fixtures),
  });
  const route = {};
  const require = createRequire(import.meta.url);
  new Function('module', 'require', outputFiles[0].text)(route, (name) => fixtures[name] ?? require(name));
  const post = (headers) => route.exports.POST(new Request('http://localhost/api/activity-imports', { method: 'POST', headers, body: '{}' }));
  const refused = await post({ [RIDE_DRAFT_ACCOUNT_HEADER]: '3' });
  assert.equal(refused.status, 403);
  assert.equal((await refused.json()).reason, 'account');
  assert.deepEqual(imports, []);
  assert.equal((await post({ [RIDE_DRAFT_ACCOUNT_HEADER]: '7' })).status, 201);
  assert.equal((await post({})).status, 201);
  assert.deepEqual(imports, [7, 7]);
});
