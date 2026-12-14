#!/usr/bin/env node
// The local "done" gate: `pnpm verify`. Runs every check that needs no secrets and never touches a
// database the app uses. The build is bundle-only (`next build`, no `prisma migrate deploy`).
// Database tests run only when TEMPOBUILDER_TEST_DATABASE_URL points at the disposable test database
// (see docs/VERIFICATION.md); otherwise their cases are skipped.
// Flags:
//   --fast  skips the production build.
//   --full  the pre-push gate (`pnpm verify:full`): starts a throwaway PostgreSQL 17 container on
//           port 55432 when no test database is configured, runs every check with database cases,
//           then the Chromium acceptance checks and the desktop tests. The container is removed after.
import { spawnSync } from 'node:child_process';
import net from 'node:net';

const fast = process.argv.includes('--fast');
const full = process.argv.includes('--full');
if (fast && full) {
  console.error('Use either --fast or --full.');
  process.exit(1);
}

const TEST_DATABASE_URL = 'postgresql://postgres:tempo_verify@127.0.0.1:55432/tempo_acceptance';
const CONTAINER = 'tempobuilder-verify-postgres';
let startedContainer = false;

function run(command, args, options = {}) {
  return spawnSync(command, args, { stdio: 'inherit', ...options });
}

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
  });
}

async function startDatabase() {
  if (process.env.TEMPOBUILDER_TEST_DATABASE_URL) return;
  if (await portInUse(55432)) {
    console.error('Port 55432 is in use. Set TEMPOBUILDER_TEST_DATABASE_URL to that disposable database, or free the port.');
    process.exit(1);
  }
  console.log('\n▶ start throwaway PostgreSQL');
  const started = run('docker', ['run', '--rm', '-d', '--name', CONTAINER,
    '-e', 'POSTGRES_PASSWORD=tempo_verify', '-e', 'POSTGRES_DB=tempo_acceptance',
    '-p', '127.0.0.1:55432:5432', 'postgres:17-alpine'], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (started.status !== 0) {
    console.error('Could not start PostgreSQL with Docker. Start Docker, or set TEMPOBUILDER_TEST_DATABASE_URL.');
    process.exit(1);
  }
  startedContainer = true;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ready = spawnSync('docker', ['exec', CONTAINER, 'pg_isready', '-U', 'postgres', '-d', 'tempo_acceptance', '-h', '127.0.0.1']);
    if (ready.status === 0) {
      process.env.TEMPOBUILDER_TEST_DATABASE_URL = TEST_DATABASE_URL;
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  stopDatabase();
  console.error('PostgreSQL did not become ready.');
  process.exit(1);
}

function stopDatabase() {
  if (startedContainer) spawnSync('docker', ['rm', '-f', CONTAINER], { stdio: 'ignore' });
  startedContainer = false;
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => { stopDatabase(); process.exit(130); });
}

if (full) await startDatabase();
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
  ...(full ? [
    ['Chromium browser', 'pnpm', ['exec', 'playwright', 'install', 'chromium']],
    ['ride recovery UI', 'pnpm', ['test:ui']],
    ['activity review and creator UI', 'node', ['--test', 'tests/activity-review.acceptance.mjs', 'tests/workout-creator.component.acceptance.mjs']],
    ['ride recovery from the server', 'node', ['--test', 'tests/ride-recovery.acceptance.mjs']],
    ['desktop tests', 'pnpm', ['--dir', 'desktop', 'test']],
  ] : []),
];

const results = [];
try {
  for (const [name, command, args] of steps) {
    console.log(`\n▶ ${name}`);
    const started = performance.now();
    const { status, signal } = run(command, args);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    const ok = status === 0;
    results.push(`${ok ? '✔' : '✖'} ${name} (${seconds}s)${signal ? ` killed by ${signal}` : ''}`);
    if (!ok) break;
  }
} finally {
  stopDatabase();
}

console.log(`\n${results.join('\n')}`);
if (results.length < steps.length || results.at(-1).startsWith('✖')) {
  console.log('\nverify failed');
  process.exit(1);
}
let mode = '';
if (full) mode = ' (--full: database, browser and desktop checks)';
if (fast) mode = ' (--fast: build skipped)';
console.log(`\nverify passed${mode}${withDatabase ? '' : ' (database cases skipped)'}`);
