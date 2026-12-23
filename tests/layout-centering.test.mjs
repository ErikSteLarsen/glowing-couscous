import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();

async function read(relativePath) {
  return readFile(path.join(root, relativePath), 'utf8');
}

test('workspace geometry has one shared owner and authentication has a separate frame', async () => {
  const uiSource = await read('components/ui.tsx');
  const css = await read('app/globals.css');
  // The merged overhaul gives PageShell named width tiers; it remains the only width owner.
  assert.match(uiSource, /const pageShellWidthClasses = \{/);
  assert.match(uiSource, /export function PageShell\(/);
  assert.match(uiSource, /mx-auto w-full max-w-\[1440px\] px-5 sm:px-7 lg:px-10/);
  assert.match(css, /max-width: var\(--page-max-width\)/);
  assert.match(uiSource, /export function AuthPageShell/);
});

test('production routes do not override page width and auth uses its own frame', async () => {
  for (const file of ['login/LoginForm.tsx', 'signup/page.tsx']) {
    const source = await read(`app/(auth)/${file}`);
    assert.match(source, /<AuthPageShell>/);
    assert.match(source, /align="center"/);
  }
  const { readdir } = await import('node:fs/promises');
  for (const file of await readdir(path.join(root, 'app/(app)'), { recursive: true })) {
    if (!file.endsWith('.tsx')) continue;
    const source = await read(`app/(app)/${file}`);
    // Pages choose a named width tier; they must not override width or padding through className.
    assert.doesNotMatch(source, /<PageShell[^>]*className="[^"]*(?:max-w|px-|py-|gap-)/);
  }
});

test('Ride home centers the choices and recent rides within the full-width terrain composition', async () => {
  const [athletePage, home, css] = await Promise.all([
    read('app/(app)/athlete/page.tsx'), read('components/ride-home/RideHome.tsx'), read('app/ride-landing.css'),
  ]);

  assert.match(athletePage, /<RideHome dashboard=\{dashboard\}/);
  assert.match(home, /<h1 id="ride-home-title">/);
  assert.match(home, /<RidgeField placement="hero"/);
  assert.match(home, /className="workspace-container ride-home__choices"/);
  assert.match(css, /\.ride-home__choices/);
});

test('session block bars show colored zones without a gray track', async () => {
  const barSource = await read('components/tempo/SessionBlockBar.tsx');

  assert.match(barSource, /bg-transparent/);
  assert.doesNotMatch(barSource, /bg-\[var\(--sunken\)\]/);
  assert.match(barSource, /intensityColor\(segment\.zone, segment\.intensityFraction\)/);
  assert.match(barSource, /segment\.intensityFraction \?\? 0\.5/);
  assert.doesNotMatch(barSource, /height: isIntensityTimeline/);
  assert.match(barSource, /authoring: 'h-40 px-1 pt-2'/);
});

test('signed-in routes use grouped app shell while auth pages stay centered', async () => {
  const rootLayoutSource = await read('app/layout.tsx');
  const signedInLayoutSource = await read('app/(app)/layout.tsx');
  const shellSource = await read('components/AppShell.tsx');
  const profileMenuSource = await read('components/AppProfileMenu.tsx');

  assert.match(rootLayoutSource, /SessionProviderWrapper/);
  assert.doesNotMatch(rootLayoutSource, /max-w-screen-2xl|max-w-7xl/);

  assert.match(signedInLayoutSource, /redirect\('\/login'\)/);
  assert.doesNotMatch(signedInLayoutSource, /\/setup/);
  assert.match(signedInLayoutSource, /<AppShell user=\{\{ name: user\.name, email: user\.email, isAdmin: isAdminEmail\(user\.email\) \}\}>/);
  assert.doesNotMatch(signedInLayoutSource, /athleteService\.findProfileByUserId/);

  assert.match(shellSource, /isFullScreenAthleteRoute\(pathname\)/);
  assert.match(shellSource, /<AppProfileMenu/);
  assert.match(profileMenuSource, /<PopoverTrigger aria-label="Account menu"/);
  assert.match(profileMenuSource, /profileActions/);
  assert.match(profileMenuSource, /SignOutButton/);
});

test('Ride home shows two matching start cards with one way into workouts and a quiet moving backdrop', async () => {
  const [home, css] = await Promise.all([read('components/ride-home/RideHome.tsx'), read('app/ride-landing.css')]);

  assert.equal(home.match(/className="ride-home__card"/g)?.length, 2);
  assert.equal(home.match(/ride-home__cta/g)?.length, 2);
  assert.match(home, /href=\{libraryHref\}[^>]*>\s*Browse workouts/);
  assert.doesNotMatch(home, /communityWorkout|WorkoutStartChooser|ride-lede/);
  assert.equal(home.match(/className="ride-home__motion /g)?.length, 2);
  assert.match(css, /prefers-reduced-motion: reduce\)[^}]*\.ride-home__motion--road > div/);
  assert.match(css, /\.ride-home__card \{[^}]*var\(--shadow-ride-card\)/);
  assert.match(css, /\.ride-home__guide \{[^}]*var\(--shadow-ride-card\)/);
});
