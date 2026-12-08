import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();

async function read(relativePath) {
  return readFile(path.join(root, relativePath), 'utf8');
}

test('share link routes stay thin, authenticated, and service-backed', async () => {
  const createRoute = await read('app/api/share-links/route.ts');
  const intakeRoute = await read('app/api/share-links/intake/route.ts');

  assert.match(createRoute, /requireSignedInUser/);
  assert.match(createRoute, /parsePositiveInteger/);
  assert.match(createRoute, /shareLinkService/);
  assert.match(intakeRoute, /requireSignedInUser/);
  assert.match(intakeRoute, /shareLinkService/);
  assert.doesNotMatch(createRoute, /prisma\./);
  assert.doesNotMatch(intakeRoute, /prisma\./);
});

test('share schema encodes named ownership relations and source deletion cascades', async () => {
  const schema = await read('prisma/schema.prisma');
  assert.match(schema, /model ShareLink/);
  assert.match(schema, /tokenHash\s+String\s+@unique/);
  assert.match(schema, /session\s+Session\?\s+@relation\("SessionShareLinks"[^\n]*onDelete: Cascade/);
  assert.match(schema, /createdBy\s+User\?\s+@relation\("ShareLinkCreator"[^\n]*onDelete: SetNull/);
  assert.match(schema, /shareLinks\s+ShareLink\[\]\s+@relation\("SessionShareLinks"\)/);
});

test('public share route is outside the signed-in shell and hardens metadata', async () => {
  const page = await read('app/share/[token]/page.tsx');
  const client = await read('app/share/[token]/ShareLandingClient.tsx');
  const appLayout = await read('app/(app)/layout.tsx');

  assert.match(page, /robots: \{ index: false, follow: false \}/);
  assert.match(page, /referrer: 'no-referrer'/);
  assert.match(page, /shareLinkService\.loadPreview/);
  assert.doesNotMatch(page, /AppShell/);
  assert.doesNotMatch(page, /prisma\./);
  assert.match(client, /'Add to Calendar'/);
  // Add to Calendar goes through the Calendar's Add workout dialog, coming back here on Cancel.
  assert.match(client, /action: 'library', draft: serializeSessionEditorDraft\(createSessionEditorDraftFromSharedProjection\(projection\)\)/);
  assert.match(client, /router\.push\(getCalendarPlacementHref\(`workout:\$\{workoutId\}`, \{ back: createSharePath\(token\) \}\)\)/);
  assert.doesNotMatch(client, /Save as Template/);
  assert.match(client, /Put it on a day in your Calendar, or edit your own copy first/);
  assert.match(client, /Edit and save to My workouts/);
  assert.match(client, /api\/share-links\/intake/);
  assert.match(appLayout, /AppShell/);
});

test('auth continuation uses the shared share-and-ride callback guard', async () => {
  const login = await read('app/(auth)/login/page.tsx');
  const signup = await read('app/(auth)/signup/page.tsx');
  const middleware = await read('proxy.ts');

  for (const source of [login, signup]) {
    assert.match(source, /getSafeCallbackPath/);
    assert.match(source, /callbackUrl/);
  }
  assert.match(await read('lib/auth-callback.ts'), /getSafeShareCallbackPath/);
  // Signed-in visitors reach shares directly; there is no account setup step to detour through.
  assert.doesNotMatch(middleware, /\/setup|role/);
  assert.match(middleware, /loginPathFor\(pathname \+ req\.nextUrl\.search\)/);
});

test('the share preview, workout library and session detail defer loading the workout builder', async () => {
  const hosts = [
    'app/share/[token]/ShareLandingClient.tsx',
    'components/WorkoutLibraryClient.tsx',
    'app/(app)/athlete/session/[sessionId]/SessionDetailClient.tsx',
  ];
  for (const host of hosts) {
    const client = await read(host);
    assert.doesNotMatch(client, /from ['"]@\/components\/WorkoutBuilder['"]/, host);
    assert.match(client, /<LazyWorkoutBuilder/, host);
  }
  const lazyBuilder = await read('components/LazyWorkoutBuilder.tsx');
  assert.match(lazyBuilder, /lazy\(\(\) =>\s+import\(['"]@\/components\/WorkoutBuilder['"]\)/);
  assert.match(lazyBuilder, /import type \{ WorkoutBuilder \} from ['"]@\/components\/WorkoutBuilder['"]/);
});

test('supported source surfaces expose share controls with copy and failure states', async () => {
  const button = await read('components/ShareLinkButton.tsx');
  const templateClient = await read('components/TrainingTemplatesClient.tsx');
  const athleteSession = await read('app/(app)/athlete/session/[sessionId]/page.tsx');

  assert.match(button, /api\/share-links/);
  assert.match(button, /Creating share link/);
  assert.match(button, /Copy link/);
  assert.match(button, /Link created\. Copy it from the box/);
  assert.doesNotMatch(templateClient, /ShareLinkButton/);
  const athleteSessionActions = await read('app/(app)/athlete/session/[sessionId]/SessionActions.tsx');
  assert.match(athleteSession, /shareable=\{!isImportOrLogged\}/);
  assert.match(athleteSessionActions, /useShareLink\('session', sessionId\)/);
  assert.match(athleteSessionActions, /<ShareLinkResult share=\{share\} showAudience \/>/);
});
