#!/usr/bin/env node
// The local "done" gate: `pnpm verify`. Runs every check that needs no secrets and never touches a
// database the app uses. The build is bundle-only (`next build`, no `prisma migrate deploy`).
// Database tests run only when TEMPOBUILDER_TEST_DATABASE_URL points at the disposable test database
// (see docs/VERIFICATION.md); otherwise their cases are skipped.
// Flags: --fast skips the production build.
import { spawnSync } from 'node:child_process';

const fast = process.argv.includes('--fast');
const withDatabase = Boolean(process.env.TEMPOBUILDER_TEST_DATABASE_URL);

const steps = [
  ['whitespace', 'git', ['diff', '--check', 'HEAD']],
  ['typecheck', 'pnpm', ['typecheck']],
  ['lint', 'pnpm', ['lint']],
  ['dead code', 'pnpm', ['check:deadcode']],
  [withDatabase ? 'tests (with database)' : 'tests', 'pnpm', [withDatabase ? 'test:db' : 'test']],
  ...(fast ? [] : [
    ['build (bundle only)', 'pnpm', ['exec', 'next', 'build']],
    ['no simulator in build', 'pnpm', ['check:no-sim-in-prod']],
  ]),
];

const results = [];
for (const [name, command, args] of steps) {
  console.log(`\n▶ ${name}`);
  const started = performance.now();
  const { status, signal } = spawnSync(command, args, { stdio: 'inherit' });
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const ok = status === 0;
  results.push(`${ok ? '✔' : '✖'} ${name} (${seconds}s)${signal ? ` killed by ${signal}` : ''}`);
  if (!ok) break;
}

console.log(`\n${results.join('\n')}`);
if (results.length < steps.length || results.at(-1).startsWith('✖')) {
  console.log('\nverify failed');
  process.exit(1);
}
console.log(`\nverify passed${fast ? ' (--fast: build skipped)' : ''}${withDatabase ? '' : ' (database cases skipped)'}`);
