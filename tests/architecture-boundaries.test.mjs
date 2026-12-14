import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();

async function read(relativePath) {
  return readFile(path.join(root, relativePath), 'utf8');
}

test('athlete pages and account routes do not access prisma directly', async () => {
  const directPrismaPaths = [
    'app/(app)/athlete/page.tsx',
    'app/(app)/athlete/workouts/page.tsx',
    'app/api/account/profile/route.ts',
  ];

  for (const relativePath of directPrismaPaths) {
    const source = await read(relativePath);
    assert.equal(
      source.includes('prisma.'),
      false,
      `${relativePath} still reaches Prisma directly instead of delegating to a service`,
    );
  }
});

test('service modules expose factory constructors', async () => {
  const athleteServiceSource = await read('lib/athlete-service.ts');

  assert.match(athleteServiceSource, /export function createAthleteService/);
});

test('project architecture skill files exist', async () => {
  const skillSource = await read('.copilot/skills/project-architecture/SKILL.md');
  const referenceSource = await read('.copilot/skills/project-architecture/REFERENCE.md');

  assert.match(skillSource, /name: project-architecture/);
  assert.match(referenceSource, /# Project Architecture Reference/);
});

test('live route delegates execution state to an accessible client', async () => {
  const livePageSource = await read('app/(app)/athlete/live/[sessionId]/page.tsx');
  const liveClientSource = await read('app/(app)/athlete/live/[sessionId]/LiveSessionClient.tsx');
  const stepperSource = await read('components/tempobuilder/Stepper.tsx');

  assert.match(livePageSource, /LiveSessionClient/);
  assert.match(liveClientSource, /advanceExecution/);
  assert.match(liveClientSource, /previousExecution/);
  assert.match(liveClientSource, /restartExecution/);
  assert.match(liveClientSource, /completion/);
  assert.match(liveClientSource, /Previous block/);
  assert.match(liveClientSource, /Next block/);
  assert.match(stepperSource, /aria-current/);
});

test('account route avoids direct prisma access in route handlers', async () => {
  const routeSource = await read('app/api/account/profile/route.ts');
  assert.equal(routeSource.includes('prisma.'), false);
  assert.match(routeSource, /requireSignedInUser/);
  assert.match(routeSource, /accountService/);
});

test('package scripts include the architecture test command', async () => {
  const packageJson = await read('package.json');

  assert.match(
    packageJson,
    /"test": "(?:prisma generate && )?node --test tests\/\*\.test\.mjs tests\/\*\.test\.ts"/,
  );
});

test('Block timer completion writes through the completion service', async () => {
  const route = await read('app/api/athlete/sessions/[sessionId]/completion/route.ts');
  const service = await read('lib/athlete-completion-service.ts');
  const timer = await read('app/(app)/athlete/live/[sessionId]/LiveSessionClient.tsx');

  assert.match(route, /athleteCompletionService\.completeSession/);
  assert.match(route, /body\.isDone !== true \|\| body\.via !== 'live'/);
  assert.match(timer, /isDone: true, localDay: .* via: 'live'/);
  assert.match(service, /recordedWith: 'live'/);
  assert.doesNotMatch(route, /prisma\./);
});
