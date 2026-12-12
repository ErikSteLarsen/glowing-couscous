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
    'app/(app)/athlete/profile/page.tsx',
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

test('completion writes planned status through the completion service', async () => {
  const completionRouteSource = await read('app/api/athlete/sessions/[sessionId]/completion/route.ts');
  const completionServiceSource = await read('lib/athlete-completion-service.ts');

  assert.match(completionRouteSource, /athleteCompletionService\.reopenSession/);
  assert.match(completionRouteSource, /typeof isDone !== 'boolean'/);
  assert.match(completionServiceSource, /status: 'planned',\s+athleteNotes: retainedNotes/);
  assert.match(completionServiceSource, /metricsSource: 'manual-actual'/);
  assert.doesNotMatch(completionRouteSource, /prisma\./);
  assert.doesNotMatch(completionRouteSource, /session\.adjusted \? 'planned' : 'planned'/);
});
