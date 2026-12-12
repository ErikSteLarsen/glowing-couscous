import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { getPrimaryNavigation, isNavigationItemActive } from '../lib/app-navigation.ts';

const root = process.cwd();
const read = (relativePath) => readFile(path.join(root, relativePath), 'utf8');
const exists = async (relativePath) =>
  access(path.join(root, relativePath))
    .then(() => true)
    .catch(() => false);

test('root route and app navigation define one signed-in personal workspace', async () => {
  const homeSource = await read('app/(auth)/page.tsx');
  const navSource = await read('lib/app-navigation.ts');

  assert.match(homeSource, /getCurrentUser/);
  assert.match(homeSource, /Ride structured workouts on your smart trainer/);
  assert.match(homeSource, /href="\/login"/);
  assert.match(homeSource, /href="\/signup"/);
  assert.doesNotMatch(homeSource, /\/setup|role/);
  assert.match(homeSource, /redirect\('\/athlete'\)/);

  assert.match(navSource, /export function getPrimaryNavigation/);
  assert.match(navSource, /export function getPrimaryNavigation\(\)/);
  assert.doesNotMatch(navSource, /label: 'Planner'/);
  assert.match(navSource, /label: 'Workouts'/);
  assert.match(navSource, /href: '\/athlete\/workouts'/);
  assert.match(navSource, /href: '\/profile'/);
  assert.match(navSource, /href: '\/settings'/);
  assert.doesNotMatch(navSource, /activeMatchPrefixes: \['\/athlete\/session', '\/athlete\/live'\]/);

  const primaryNavigationSource = navSource.split('export const profileActions')[0];
  assert.doesNotMatch(primaryNavigationSource, /Settings/);
});

test('navigation matching prefers the most specific active destination', async () => {
  const navSource = await read('lib/app-navigation.ts');
  const sidebarSource = await read('components/AppSidebar.tsx');

  assert.match(navSource, /export function isNavigationItemActive/);
  assert.match(navSource, /getMatchSpecificity\(candidate\) > getMatchSpecificity\(item\)/);
  assert.match(sidebarSource, /isNavigationItemActive\(props\.pathname, item, navItems\)/);
});

test('mobile uses the hamburger drawer as its only navigation, without a bottom bar', async () => {
  const shellSource = await read('components/AppShell.tsx');
  const navSource = await read('lib/app-navigation.ts');
  const cssSource = await read('app/globals.css');

  assert.doesNotMatch(shellSource, /aria-label="Primary navigation"|fixed inset-x-0 bottom-0/);
  assert.doesNotMatch(navSource, /getMobileNavigation/);
  assert.doesNotMatch(cssSource, /--mobile-nav-(clearance|height)/);
  assert.match(shellSource, /aria-label="Open menu"/);
  assert.match(shellSource, /import Link from 'next\/link'/);
  assert.doesNotMatch(shellSource, /<a\s/);
});

test('the drawer reaches every personal training destination the bottom bar had', () => {
  const items = getPrimaryNavigation();
  for (const href of ['/athlete', '/athlete/workouts', '/athlete/activity']) {
    assert.ok(items.some((item) => item.href === href), href);
  }
  const activity = items.find((item) => item.label === 'My activities');
});

test('the workout editor replaces the list and its header, returning to the list position on Back', async () => {
  const workoutsClientSource = await read('components/WorkoutLibraryClient.tsx');
  const focusSource = await read('components/FocusWorkouts.tsx');

  assert.match(workoutsClientSource, /\{editorOpen \? null : listIntro\(\{ drafts: draftsControl \}\)\}/);
  assert.match(workoutsClientSource, /\{!editorOpen && showMine \? <section/);
  assert.match(workoutsClientSource, /<BackButton destination="Workouts" onClick=\{\(\) => requestDraftAction\(\{ kind: 'close' \}\)\}/);
  assert.match(workoutsClientSource, /rememberListPosition/);
  assert.match(workoutsClientSource, /<MenuItem destructive onSelect=\{\(\) => deleteWorkout\(\)\}>/);
  assert.match(workoutsClientSource, /onDelete=\{\(\) => deleteWorkout\(workout\.id, workout\.title\)\}/);
  assert.match(workoutsClientSource, /window\.confirm\(`Delete "\$\{workoutName\}"/);
  assert.match(focusSource, /listIntro=\{listIntro\}/);
});

test('saved workouts open a detail page in the same layout as public workouts, with Edit', async () => {
  const [ownedPage, publicPage, focusSource, actionsSource] = await Promise.all([
    'app/(app)/athlete/workouts/[id]/page.tsx',
    'app/(app)/athlete/library/[slug]/page.tsx',
    'components/FocusWorkouts.tsx',
    'components/library/MyWorkoutActions.tsx',
  ].map(read));

  for (const page of [ownedPage, publicPage]) assert.match(page, /<WorkoutDetail/);
  assert.match(ownedPage, /workoutLibraryService\.getForOwner\(user\.id, workoutId\)/);
  assert.doesNotMatch(ownedPage, /prisma\./);
  assert.match(focusSource, /workoutHref=\{myWorkoutHref\}/);
  assert.match(actionsSource, /<WorkoutStartChooser/);
  assert.match(actionsSource, /source=\{\{ kind: 'workout', id, from: null \}\}/);
  assert.match(actionsSource, /href=\{editWorkoutHref\(id, 'detail'\)\}/);
});

test('desktop sidebar stays within the viewport and owns its overflow', async () => {
  const sidebarSource = await read('components/AppSidebar.tsx');

  // The merged rail keeps the sidebar fixed to the viewport height and lets it scroll internally.
  assert.match(sidebarSource, /fixed inset-y-0 .*overflow-y-auto/);
  assert.match(sidebarSource, /flex min-h-full flex-col/);
});

test('workspace pages keep shared navigation without adding secondary entry points to Activity', async () => {
  const pageSources = await Promise.all([
    'app/(app)/athlete/page.tsx',
    'app/(app)/athlete/activity/page.tsx',
    'app/(app)/athlete/workouts/page.tsx',
  ].map(read));

  for (const source of pageSources.filter((_, index) => index !== 0 && index !== 1)) {
    assert.doesNotMatch(source, /actions=\{/);
  }
});

test('summary-only activity outcomes do not offer workout editing', async () => {
  const activityPage = await read('app/(app)/athlete/activity/page.tsx');
  const athleteSession = await read('app/(app)/athlete/session/[sessionId]/page.tsx');

  // Which sources are summary-only is pinned in tests/activity-source-rules.test.ts.
  assert.doesNotMatch(activityPage, /label: .Compliance./);
  assert.match(athleteSession, /const totalsOnly = hasOnlyActivityTotals\(detail\.session\.metricsSource\);/);
  assert.match(athleteSession, /totalsOnly \? null : <SessionDetailClient/);
});

test('moved athlete pages still avoid direct prisma access', async () => {
  for (const relativePath of [
    'app/(app)/athlete/page.tsx',
    'app/(app)/profile/page.tsx',
  ]) {
    const source = await read(relativePath);
    assert.equal(source.includes('prisma.'), false, `${relativePath} still reaches Prisma directly`);
  }
});

test('profile and settings routes use shared account service and profile alias redirect', async () => {
  const accountServiceSource = await read('lib/account-service.ts');
  const apiAuthSource = await read('lib/api-auth.ts');
  const authSessionSource = await read('lib/auth-session.ts');
  const profileRouteSource = await read('app/api/account/profile/route.ts');
  const profilePageSource = await read('app/(app)/profile/page.tsx');
  const profileClientSource = await read('app/(app)/profile/ProfileClient.tsx');
  const settingsPageSource = await read('app/(app)/settings/page.tsx');
  const settingsClientSource = await read('app/(app)/settings/SettingsClient.tsx');
  const profileAliasSource = await read('app/(app)/athlete/profile/page.tsx');
  const authIdentity = await read('lib/auth-session-identity.ts');

  assert.match(accountServiceSource, /export function createAccountService/);
  assert.match(accountServiceSource, /async updateProfile/);
  assert.match(apiAuthSource, /export async function requireSignedInUser/);
  assert.doesNotMatch(authSessionSource, /role/i);
  assert.match(authSessionSource, /parseSessionPrincipal\(session\.user\)/);
  assert.match(profileRouteSource, /accountService\.updateProfile/);
  assert.match(profilePageSource, /ProfileClient/);
  assert.match(profileClientSource, /useSession\(\)/);
  assert.match(settingsPageSource, /SettingsClient/);
  assert.match(settingsClientSource, /metric|notification|overview/i);
  assert.match(profileAliasSource, /redirect\('\/profile'\)/);
  assert.match(authIdentity, /select: \{ name: true, email: true, sessionVersion: true \}/);
});

test('Settings owns Strava connection management', async () => {
  const [settings, connections, callback] = await Promise.all([
    'app/(app)/settings/page.tsx',
    'app/(app)/settings/StravaConnectionSettings.tsx',
    'app/api/strava/callback/route.ts',
  ].map(read));

  assert.match(settings, /<StravaConnectionSettings/);
  assert.match(connections, /id="connections"/);
  assert.ok(connections.includes('href="/api/strava/connect"'));
  assert.ok(connections.includes("fetch('/api/strava/connection', { method: 'DELETE' }"));
  assert.ok(callback.includes("const CONNECTIONS_PATH = '/settings#connections'"));
});

test('detail entry points validate dynamic ids before loading data', async () => {
  const athleteSessionPageSource = await read('app/(app)/athlete/session/[sessionId]/page.tsx');
  const athleteLivePageSource = await read('app/(app)/athlete/live/[sessionId]/page.tsx');

  assert.match(athleteSessionPageSource, /const parsedSessionId = Number\(sessionId\)/);
  assert.match(athleteSessionPageSource, /notFound\(\)/);
  assert.match(athleteLivePageSource, /const parsedSessionId = Number\(sessionId\)/);
  assert.match(athleteLivePageSource, /notFound\(\)/);
});

test('session detail leads with the work or the outcome and keeps secondary actions in one menu', async () => {
  const page = await read('app/(app)/athlete/session/[sessionId]/page.tsx');
  const actions = await read('app/(app)/athlete/session/[sessionId]/SessionActions.tsx');

  const recorded = page.slice(page.indexOf('if (detail.session.recordedRideId !== null && isCompleted)'));
  assert.ok(recorded.indexOf('<RecordedActivityReview') > 0);
  assert.match(recorded, /Part of the ride/);
  const planned = page.slice(page.indexOf('{structure}'));
  const order = ['{structure}', '{completion}', '<SessionBlockDetails', '{description}'];
  const positions = order.map((marker) => planned.indexOf(marker));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual([...positions].sort((left, right) => left - right), positions);
  assert.match(page, /\[grid-template-areas:'overview_side'_'rest_side'\]/);
  assert.match(page, /has-\[\[data-session-editing\]\]/);
  assert.doesNotMatch(page, /<TopBar[^>]*description=/);
  assert.match(page, /<LogCompletionLink/);
  assert.match(actions, /Mark as done/);
  assert.match(actions, /querySelector<HTMLElement>\('#session-notes'\)/);
  for (const label of ['Download .tcx file', 'Delete activity']) {
    assert.ok(actions.includes(label), label);
  }
});

test('My activities and ride review show the saved Strava upload status', async () => {
  const [page, detail, status] = await Promise.all([
    'app/(app)/athlete/activity/page.tsx',
    'app/(app)/athlete/session/[sessionId]/page.tsx',
    'components/StravaUploadStatus.tsx',
  ].map(read));
  assert.match(page, /title="My activities"/);
  assert.match(page, /<ActivityFilterBar filters=\{filters\} \/>/);
  assert.match(page, /<StravaUploadStatus url=\{activity\.stravaPostActivityId/);
  assert.match(detail, /<StravaUploadStatus url=\{stravaPost\.posted\.url\}/);
  assert.match(detail, /<StravaUploadStatus url=\{null\}/);
  assert.match(status, /Not uploaded to Strava/);
  assert.match(status, /href=\{url\}/);
});

test('Workouts lists send card summaries and the editor loads one owner-scoped workout', async () => {
  const page = await read('app/(app)/athlete/workouts/page.tsx');
  const route = await read('app/api/athlete/workouts/[sessionId]/route.ts');

  assert.match(page, /workouts=\{workouts\.map\(\(workout\) => toOwnedWorkoutCard\(workout, performanceProfile\)\)\}/);
  assert.match(page, /communityWorkouts=\{communityWorkouts\.map\(\(workout\) => toCommunityWorkoutCard\(workout, performanceProfile\)\)\}/);
  assert.match(route, /export async function GET[\s\S]*?requireSignedInUser[\s\S]*?workoutLibraryService\.getForOwner\(user\.id, parsedSessionId\)[\s\S]*?export async function PATCH/);
  assert.match(await read('components/WorkoutLibraryClient.tsx'), /onEdit=\{\(\) => void editWorkout\(workout\.id\)\}/);
});
