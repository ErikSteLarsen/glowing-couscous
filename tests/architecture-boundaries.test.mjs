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
    'app/(app)/athlete/templates/page.tsx',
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
  const templateServiceSource = await read('lib/template-service.ts');

  assert.match(athleteServiceSource, /export function createAthleteService/);
  assert.match(templateServiceSource, /export function createTemplateService/);
});

test('project architecture skill files exist', async () => {
  const skillSource = await read('.copilot/skills/project-architecture/SKILL.md');
  const referenceSource = await read('.copilot/skills/project-architecture/REFERENCE.md');

  assert.match(skillSource, /name: project-architecture/);
  assert.match(referenceSource, /# Project Architecture Reference/);
});

test('workout flow previews share one public interactive surface', async () => {
  const [componentSource, flowlineSource, workbenchSource, trailSource] = await Promise.all([
    read('components/design/WorkoutFlowPreviews.tsx'),
    read('app/design/workout-flow/flowline/page.tsx'),
    read('app/design/workout-flow/workbench/page.tsx'),
    read('app/design/workout-flow/trail/page.tsx'),
  ]);

  for (const routeSource of [flowlineSource, workbenchSource, trailSource]) {
    assert.match(routeSource, /WorkoutFlowPreviews/);
    assert.match(routeSource, /direction=/);
  }
  assert.match(componentSource, /DndContext/);
  assert.match(componentSource, /suppressPresetClick/);
  assert.match(componentSource, /onPaletteAdd/);
  assert.match(componentSource, /aria-pressed/);
  assert.match(componentSource, /trailIntention/);
});

test('workbench previews preserve the library and inspector while varying the center surface', async () => {
  const [componentSource, terrainSource, ribbonSource, stagingSource] = await Promise.all([
    read('components/design/WorkoutFlowPreviews.tsx'),
    read('app/design/workout-flow/workbench/terrain/page.tsx'),
    read('app/design/workout-flow/workbench/ribbon/page.tsx'),
    read('app/design/workout-flow/workbench/staging/page.tsx'),
  ]);

  assert.match(terrainSource, /workbenchVariant="terrain"/);
  assert.match(ribbonSource, /workbenchVariant="ribbon"/);
  assert.match(stagingSource, /workbenchVariant="staging"/);
  assert.match(componentSource, /function WorkbenchPalette/);
  assert.match(componentSource, /function Inspector/);
  assert.match(componentSource, /function TerrainWorkbench/);
  assert.match(componentSource, /function RibbonWorkbench/);
  assert.match(componentSource, /function StagingWorkbench/);
  assert.match(componentSource, /function SelectionTray/);
  assert.match(componentSource, /function StagingShelf/);
  assert.match(componentSource, /--terrain-height/);
  assert.match(componentSource, /onToggleSelect/);
  assert.match(componentSource, /onCommitStaged/);
});

test('athlete home uses the overhaul composition with explicit session actions', async () => {
  const athleteRouteSource = await read('app/(app)/athlete/page.tsx');
  const sessionRowSource = await read('components/tempobuilder/SessionRow.tsx');
  const statusBadgeSource = await read('components/tempobuilder/StatusBadge.tsx');

  assert.match(athleteRouteSource, /HomeTrainingSetup/);
  assert.match(athleteRouteSource, /next-event-heading/);
  assert.doesNotMatch(athleteRouteSource, /OverdueSessions|See missed workouts/);
  assert.match(athleteRouteSource, /<HomeSummaryDialog[\s\S]*<PerformanceChart[\s\S]*<\/HomeSummaryDialog>/);
  assert.match(athleteRouteSource, /<HomeSummaryDialog[\s\S]*<WeeklyVolumeChart[\s\S]*<\/HomeSummaryDialog>/);
  assert.match(athleteRouteSource, /<WorkoutStartChooser/);
  assert.match(athleteRouteSource, /Rest day|Done for today/);
  assert.match(athleteRouteSource, /athlete\/session/);
  assert.doesNotMatch(sessionRowSource, /StatusBadge|showStatus/);
  assert.match(statusBadgeSource, /status === 'completed'/);
  assert.match(sessionRowSource, /break-words text-\[13px\] font-semibold/);
});

test('template workflow supports duplication and library filtering', async () => {
  const templateServiceSource = await read('lib/template-service.ts');
  const duplicateRouteSource = await read('app/api/athlete/templates/[templateId]/duplicate/route.ts');
  const templatesClientSource = await read('components/TrainingTemplatesClient.tsx');

  assert.match(templateServiceSource, /duplicateForOwner/);
  assert.match(duplicateRouteSource, /templateService\.duplicateForOwner/);
  assert.match(templatesClientSource, /setNotice/);
  assert.match(templatesClientSource, /setFilter/);
  assert.match(templatesClientSource, /Duplicate/);
});

test('template cards keep Add to Calendar visible, edit from the title and tuck Duplicate/Delete into the overflow menu', async () => {
  const templatesClientSource = await read('components/TrainingTemplatesClient.tsx');

  assert.match(templatesClientSource, /size="compact">Add to Calendar<span className="sr-only">: \{template\.name\}<\/span><\/ActionLink>/);
  assert.match(templatesClientSource, /aria-label=\{`Edit \$\{template\.name\}`\}[^>]*onClick=\{\(\) => edit\(template\)\}/);
  assert.match(templatesClientSource, /<MenuItem onSelect=\{\(\) => void mutate\(`\/api\/athlete\/templates\/\$\{template\.id\}\/duplicate`, 'POST'\)\}>/);
  assert.match(templatesClientSource, /<MenuItem destructive onSelect=/);
  // The preview lists only days with workouts; the editor keeps all seven days.
  assert.match(templatesClientSource, /return titles\.length \? \[\{ day, titles \}\] : \[\]/);
  assert.match(templatesClientSource, /'No workout'|>No workout</);
  assert.doesNotMatch(templatesClientSource, /More actions<\/summary>|>\s*Edit routine\s*<\/(button|a)>/);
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
    /"test": "(?:prisma generate && )?node --experimental-strip-types --test tests\/\*\.test\.mjs tests\/\*\.test\.ts"/,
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
