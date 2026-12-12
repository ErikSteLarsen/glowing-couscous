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
  assert.match(homeSource, /Plan your training week/);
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
  assert.equal(isNavigationItemActive('/athlete/import', activity, items), true);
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

test('workspace pages keep shared navigation while Activity exposes its primary logging action', async () => {
  const pageSources = await Promise.all([
    'app/(app)/athlete/page.tsx',
    'app/(app)/athlete/activity/page.tsx',
    'app/(app)/athlete/workouts/page.tsx',
  ].map(read));

  for (const source of pageSources.filter((_, index) => index !== 0 && index !== 1)) {
    assert.doesNotMatch(source, /actions=\{/);
  }
  assert.match(pageSources[1], /actions=\{<AddActivity/);
  assert.doesNotMatch(pageSources[1], /<ManualActivityForm|<ActivityImportForm/);
});

test('Add activity offers all three intake paths and preserves prior entry hashes', async () => {
  const [chooser, manual, imports] = await Promise.all([
    'app/(app)/athlete/activity/AddActivity.tsx',
    'app/(app)/athlete/activity/ManualActivityForm.tsx',
    'app/(app)/athlete/import/page.tsx',
  ].map(read));

  assert.match(chooser, /Log manually/);
  assert.match(chooser, /href="\/athlete\/import\?from=activity#activity-files"/);
  assert.match(chooser, /href="\/athlete\/import\?from=activity#strava"/);
  assert.match(chooser, /hash === '#log-activity'/);
  assert.match(chooser, /hash === '#import-activity'.*summary=1#import-summary/);
  assert.match(manual, /<details.*>[\s\S]*More details[\s\S]*name="distanceKm"[\s\S]*name="rpe"[\s\S]*name="notes"[\s\S]*<\/details>/);
  assert.match(manual, /Save on its own/);
  assert.match(imports, /Advanced options[\s\S]*Import totals only/);
});

test('summary-only activity outcomes keep their own editor', async () => {
  const activityPage = await read('app/(app)/athlete/activity/page.tsx');
  const athleteSession = await read('app/(app)/athlete/session/[sessionId]/page.tsx');

  // Which sources are summary-only is pinned in tests/activity-source-rules.test.ts.
  assert.doesNotMatch(activityPage, /label: .Compliance./);
  assert.match(athleteSession, /const isImportOrLogged = hasOnlyActivityTotals\(detail\.session\.metricsSource\);/);
  assert.match(athleteSession, /shareable=\{!isImportOrLogged\}/);
  assert.match(athleteSession, /<Surface id="session-outcome" className="scroll-mt-20 space-y-3 md:scroll-mt-6">/);
  assert.match(athleteSession, /isImportOrLogged \? null : <SessionDetailClient/);
  assert.match(athleteSession, /isImportOrLogged && detail\.session\.blocks\.length === 0/);
  assert.match(athleteSession, /This activity only has totals, so there are no blocks to show\./);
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

test('Settings owns Strava connection management and Import retains the inbox', async () => {
  const [settings, connections, imports, inbox] = await Promise.all([
    'app/(app)/settings/page.tsx',
    'app/(app)/settings/StravaConnectionSettings.tsx',
    'app/(app)/athlete/import/page.tsx',
    'components/StravaImportPanel.tsx',
  ].map(read));

  assert.match(settings, /<StravaConnectionSettings/);
  assert.match(connections, /id="connections"/);
  assert.match(connections, /href="\/api\/strava\/connect"/);
  assert.match(connections, /fetch\('\/api\/strava\/connection', \{ method: 'DELETE' \}/);
  assert.match(connections, /withBackOrigin\('\/athlete\/import#strava', 'settings'\)/);
  assert.match(imports, /redirect\(`\/settings\?strava=\$\{encodeURIComponent\(query\.strava\)\}#connections`\)/);
  assert.match(inbox, /href="\/settings#connections"/);
  assert.doesNotMatch(inbox, /\/api\/strava\/(connect|connection)\b/);
});

test('Import leads with file intake and keeps local inbox refresh in the options menu', async () => {
  const [imports, inbox] = await Promise.all([
    'components/ActivityImportClient.tsx',
    'components/StravaImportPanel.tsx',
  ].map(read));

  assert.match(imports, /Choose activity files[\s\S]*<StravaImportPanel[\s\S]*Imported activities/);
  assert.match(inbox, /Check Strava now/);
  assert.match(inbox, /<MenuItem disabled=\{refreshing \|\| syncing\} onSelect=\{\(\) => startRefresh\(\(\) => router\.refresh\(\)\)\}>[\s\S]*Refresh inbox[\s\S]*<\/MenuItem>/);
  assert.match(inbox, /Needs review \(\{pendingActivities\.length\}\)/);
  assert.doesNotMatch(inbox, /server environment|webhooks are not configured/);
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

  const recorded = page.slice(page.indexOf('if (detail.session.importedActivityId !== null && isCompleted)'));
  assert.ok(recorded.indexOf('<RecordedActivityReview') > 0);
  assert.match(recorded, /Part of the ride/);
  const planned = page.slice(page.indexOf('{structure}'));
  const order = ['{structure}', '{recordedOutcome}', '{completion}', '<SessionBlockDetails', '{description}'];
  const positions = order.map((marker) => planned.indexOf(marker));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual([...positions].sort((left, right) => left - right), positions);
  assert.match(page, /\[grid-template-areas:'overview_side'_'rest_side'\]/);
  assert.match(page, /has-\[\[data-session-editing\]\]/);
  assert.doesNotMatch(page, /<TopBar[^>]*description=/);
  assert.match(page, /<LogCompletionLink/);
  assert.match(actions, /Mark as done/);
  assert.match(actions, /querySelector<HTMLElement>\('#session-notes'\)/);
  for (const label of ['Download .tcx file', 'Delete activity', 'Create share link']) {
    assert.ok(actions.includes(label), label);
  }
});

test('My activities marks what was recorded in TempoBuilder', async () => {
  const page = await read('app/(app)/athlete/activity/page.tsx');
  const live = await read('app/(app)/athlete/live/[sessionId]/LiveSessionClient.tsx');
  const completionRoute = await read('app/api/athlete/sessions/[sessionId]/completion/route.ts');
  const importService = await read('lib/activity-import-service.ts');
  assert.match(page, /title="My activities"/);
  assert.match(page, /ACTIVITY_SOURCE_GROUPS\.map/);
  assert.match(page, /<SourceBadge source=\{activity\.source\} \/>/);
  assert.match(page, /<ActivityFilterBar filters=\{filters\} \/>/);
  assert.doesNotMatch(page, /Apply filters/);
  assert.match(live, /via: 'live'/);
  assert.match(completionRoute, /via: body\.via === 'live' \? 'live' : undefined/);
  assert.match(importService, /const isRide = !provenance\.sourceProvider && value\.recorder === 'ride'/);
  assert.match(importService, /recordedWith: isRide \? 'ride' : null/);
});

test('Workouts lists send card summaries and the editor loads one owner-scoped workout', async () => {
  const page = await read('app/(app)/athlete/workouts/page.tsx');
  const route = await read('app/api/athlete/workouts/[sessionId]/route.ts');

  assert.match(page, /workouts=\{workouts\.map\(\(workout\) => toOwnedWorkoutCard\(workout, performanceProfile\)\)\}/);
  assert.match(page, /communityWorkouts=\{communityWorkouts\.map\(\(workout\) => toCommunityWorkoutCard\(workout, performanceProfile\)\)\}/);
  assert.match(route, /export async function GET[\s\S]*?requireSignedInUser[\s\S]*?workoutLibraryService\.getForOwner\(user\.id, parsedSessionId\)[\s\S]*?export async function PATCH/);
  assert.match(await read('components/WorkoutLibraryClient.tsx'), /onEdit=\{\(\) => void editWorkout\(workout\.id\)\}/);
});
