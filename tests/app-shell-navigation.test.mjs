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
  assert.match(navSource, /label: 'Calendar'/);
  assert.doesNotMatch(navSource, /label: 'Planner'/);
  assert.match(navSource, /label: 'Workouts'/);
  assert.match(navSource, /href: '\/athlete\/workouts'/);
  assert.match(navSource, /href: '\/athlete\/calendar'/);
  assert.match(navSource, /href: '\/athlete\/templates'/);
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
  for (const href of ['/athlete', '/athlete/calendar', '/athlete/workouts', '/athlete/activity']) {
    assert.ok(items.some((item) => item.href === href), href);
  }
  const activity = items.find((item) => item.label === 'My activities');
  assert.equal(isNavigationItemActive('/athlete/import', activity, items), true);
});

test('Workouts keeps its owner-scoped list and session detail keeps its entry context', async () => {
  const workoutsPageSource = await read('app/(app)/athlete/workouts/page.tsx');
  const workoutsClientSource = await read('components/WorkoutLibraryClient.tsx');
  const sessionPageSource = await read('app/(app)/athlete/session/[sessionId]/page.tsx');
  const calendarPageSource = await read('app/(app)/athlete/calendar/AthleteCalendar.tsx');
  const calendarSource = await read('app/(app)/athlete/calendar/AthleteCalendar.tsx');
  const profileMenuSource = await read('components/AppProfileMenu.tsx');

  const navigationSource = await read('lib/app-navigation.ts');

  assert.match(workoutsPageSource, /workoutLibraryService\.listForOwner\(user\.id\)/);
  assert.doesNotMatch(workoutsPageSource, /athleteService\.loadWorkoutList|Scheduled work|SessionRow|from=workouts/);
  assert.doesNotMatch(navigationSource, /activeMatchPrefixes: \['\/athlete\/session', '\/athlete\/live'\]/);
  assert.match(sessionPageSource, /resolveBackTarget\(\{ route: 'session', from, calendar \}\)/);
  assert.match(sessionPageSource, /searchParams/);
  assert.match(calendarSource, /withBackOrigin\(`\/athlete\/session\/\$\{sessionId\}`, 'calendar'/);
  assert.match(profileMenuSource, /isProfileActionActive/);
  assert.match(profileMenuSource, /aria-current=\{isActive \? 'page' : undefined\}/);
  assert.match(workoutsClientSource, /const \[editorOpen, setEditorOpen\] = useState\(\(\) => entry !== null\)/);
  assert.match(workoutsPageSource, /initialWorkoutId=\{catalogWorkout \? null : initialWorkoutId\}/);
  assert.match(workoutsClientSource, /if \(editorOpen && isDirty\)/);
  assert.match(workoutsClientSource, /Discard unsaved changes\?/);
  assert.match(workoutsClientSource, /Keep editing/);
  assert.match(workoutsClientSource, /Discard changes/);
  assert.match(workoutsClientSource, /sticky bottom-0/);
});

test('Workouts has one New workout entry, and saved workouts keep Add to Calendar and sharing like public ones', async () => {
  const workoutsClientSource = await read('components/WorkoutLibraryClient.tsx');
  const myActionsSource = await read('components/library/MyWorkoutActions.tsx');

  assert.match(workoutsClientSource, /New workout/);
  assert.match(workoutsClientSource, /Build with guidance/);
  assert.match(workoutsClientSource, /Build from scratch/);
  assert.match(workoutsClientSource, /Start from public library/);
  assert.match(myActionsSource, /<ScheduleLink href=\{myWorkoutScheduleHref\(id\)\}/);
  assert.match(myActionsSource, />Add to Calendar\s*<\/MenuItem>/);
  assert.match(myActionsSource, />Edit<\/MenuItem>/);
  assert.doesNotMatch(workoutsClientSource, /Plan this|Build guided workout|Create manually/);
  assert.match(myActionsSource, /<MenuItem onSelect=\{share\.createLink\}>/);
  assert.match(workoutsClientSource, /<MyWorkoutMenu /);
  assert.doesNotMatch(workoutsClientSource, /<ShareLinkButton/);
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

test('Library detail keeps Start workout and Add to Calendar visible and adds through the Calendar dialog', async () => {
  const actionsSource = await read('components/library/LibraryWorkoutActions.tsx');
  const detailSource = await read('app/(app)/athlete/library/[slug]/page.tsx');
  const layoutSource = await read('components/library/WorkoutDetail.tsx');
  const scheduleSource = await read('app/(app)/athlete/library/[slug]/schedule/page.tsx');
  const dialogSource = await read('app/(app)/athlete/calendar/AddWorkoutDialog.tsx');

  assert.match(actionsSource, /<WorkoutStartChooser/);
  assert.match(actionsSource, /href=\{catalogScheduleHref\(slug\)\}/);
  assert.doesNotMatch(actionsSource, /type="date"/);
  assert.match(actionsSource, /<LibraryWorkoutMenu/);
  // Add to Calendar links come back to the page they were opened from on Cancel.
  assert.match(actionsSource, /<ReturnHereLink href=\{href\}/);
  assert.match(await read('components/library/LibraryWorkoutMenu.tsx'), /render=\{<ReturnHereLink href=\{catalogScheduleHref\(slug\)\}/);
  assert.match(await read('components/library/MyWorkoutActions.tsx'), /render=\{<ReturnHereLink href=\{myWorkoutScheduleHref\(id\)\}/);
  assert.match(scheduleSource, /parseCalendarReturn\(back\) \?\? `\/athlete\/library\//);
  const menuSource = await read('components/library/LibraryWorkoutMenu.tsx');
  assert.match(menuSource, /href=\{customizeWorkoutHref\(slug, sport\)\}/);
  assert.match(menuSource, />Customize/);
  assert.match(detailSource, /<WorkoutDetail/);
  // Chart, then the headline numbers, then blocks beside time in zone, then how to ride it; no tags.
  const order = ['<WorkoutProfileExplorer', 'id="workout-details"', 'id="workout-blocks"', 'id="workout-zones"', 'id="workout-about"'].map((marker) => layoutSource.indexOf(marker));
  assert.ok(order.every((index, position) => index > 0 && (position === 0 || index > order[position - 1])), String(order));
  assert.doesNotMatch(layoutSource, /<details|workout-tags/);
  assert.match(detailSource, /label: 'Intensity factor'/);
  // The old Schedule URL opens the same Add workout dialog, on tomorrow by default.
  assert.match(scheduleSource, /redirect\(getCalendarPlacementHref\(`catalog:\$\{workout\.slug\}`, \{\n    date: day,/);
  assert.match(scheduleSource, /addDayKeys\(todayInZone\(/);
  assert.match(dialogSource, /\/api\/athlete\/library\/\$\{encodeURIComponent\(id\)\}\/schedule/);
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

test('Calendar add dialogs only place defined sources on chosen dates', async () => {
  const calendarPageSource = await read('app/(app)/athlete/calendar/page.tsx');
  const optionsSource = await read('lib/placement-options.ts');
  const workoutDialogSource = await read('app/(app)/athlete/calendar/AddWorkoutDialog.tsx');
  const planDialogSource = await read('app/(app)/athlete/calendar/AddPlanDialog.tsx');
  const templatesClientSource = await read('components/TrainingTemplatesClient.tsx');
  const calendarSource = await read('app/(app)/athlete/calendar/AthleteCalendar.tsx');

  assert.doesNotMatch(calendarPageSource, /loadPlacementWorkspace/);
  assert.match(optionsSource, /workoutLibraryService\.listForOwner\(userId\)/);
  // Every public library workout is offered next to the saved ones.
  assert.match(optionsSource, /createCatalogListEntries\(workoutCatalog\)/);
  assert.match(calendarPageSource, /resolvePlannerSourceSelection\(source/);
  assert.match(calendarPageSource, /<AddWorkoutDialog/);
  assert.match(calendarPageSource, /<AddPlanDialog/);
  for (const source of [workoutDialogSource, planDialogSource]) {
    assert.doesNotMatch(source, /WorkoutBuilder|Start from scratch|Create session|PlannerDesk/);
  }
  assert.match(workoutDialogSource, /\/api\/athlete\/planner\/placements/);
  assert.match(planDialogSource, /\/api\/athlete\/planner\/placements/);
  // One way in for each goal: plans are not repeated in the ⋯ menu.
  assert.match(calendarSource, /Add training plan/);
  assert.doesNotMatch(calendarSource, /Apply a training plan/);
  // Calendar shortcuts (arrows, T, W, M) are off while a dialog is open, and a new URL starts a fresh draft.
  assert.match(calendarPageSource, /shortcutsEnabled=\{!placement\}/);
  assert.match(calendarSource, /if \(!shortcutsEnabled\) return;/);
  assert.match(calendarPageSource, /key=\{dialogKey\}/);
  assert.match(await read('components/library/MyWorkoutActions.tsx'), /getCalendarPlacementHref\(`workout:\$\{id\}`\)/);
  // Cancelling placement returns to the plan's own tab.
  assert.match(templatesClientSource, /getCalendarPlacementHref\(`template:\$\{template\.id\}`, \{ back: trainingPlansHref\('mine'\) \}\)/);
  assert.doesNotMatch(templatesClientSource, /\/athlete\/calendar\?add=1&template=/);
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
    'app/(app)/athlete/templates/page.tsx',
    'app/(app)/athlete/workouts/page.tsx',
  ].map(read));

  for (const source of pageSources.filter((_, index) => index !== 0 && index !== 1)) {
    assert.doesNotMatch(source, /actions=\{/);
  }
  assert.match(pageSources[0], /href="\/athlete\/events"/);
  assert.match(pageSources[1], /actions=\{<AddActivity/);
  assert.doesNotMatch(pageSources[1], /<ManualActivityForm|<ActivityImportForm/);
  assert.doesNotMatch(pageSources[1], /ActionLink href="\/(athlete\/calendar|athlete\/planner)"/);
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

test('summary-only activity outcomes do not offer structured comparison or editing', async () => {
  const activityPage = await read('app/(app)/athlete/activity/page.tsx');
  const athleteSession = await read('app/(app)/athlete/session/[sessionId]/page.tsx');

  // Which sources are summary-only is pinned in tests/activity-source-rules.test.ts.
  assert.doesNotMatch(activityPage, /label: .Compliance./);
  // Summary-only sources never compare: canCompareActivity (tests/session-comparison.test.ts) decides per activity.
  assert.match(activityPage, /actions=\{activity\.canCompare \? <SessionComparisonDialog/);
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

test('template and detail entry points validate dynamic ids before loading data', async () => {
  const templateRouteSource = await read('app/api/athlete/templates/[templateId]/route.ts');
  const athleteSessionPageSource = await read('app/(app)/athlete/session/[sessionId]/page.tsx');
  const athleteLivePageSource = await read('app/(app)/athlete/live/[sessionId]/page.tsx');

  assert.match(templateRouteSource, /parsePositiveInteger\(templateId\)/);
  assert.match(templateRouteSource, /parsedTemplateId === null/);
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
  assert.ok(recorded.indexOf('<RecordedActivityReview') < recorded.indexOf('id="planned-workout"'));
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
  // Rights come from the server-side session detail, never from the client.
  assert.match(page, /move=\{detail\.session\.canReschedule \?/);
  assert.match(page, /canDelete=\{detail\.session\.canDelete\}/);
  assert.match(page, /statusAction=\{detail\.session\.statusAction\}/);
  for (const label of ['Change this workout', 'Move to another day…', 'Skip workout', 'Create share link', 'Remove from Calendar']) {
    assert.ok(actions.includes(label), label);
  }
  assert.match(actions, /statusAction === 'plan-again'/);
});

test('Home has no quick-access Events button; Events lives in the drawer', async () => {
  const homeSource = await read('app/(app)/athlete/page.tsx');
  assert.doesNotMatch(homeSource, />Events<\/Link>/);
  assert.ok(getPrimaryNavigation().some((item) => item.label === 'Events' && item.href === '/athlete/events'));
});

test('Home adds workouts on a chosen day through the Calendar dialog and comes back on Cancel', async () => {
  const homeSource = await read('app/(app)/athlete/page.tsx');
  const weekSource = await read('components/HomeWeekDays.tsx');
  const calendarPageSource = await read('app/(app)/athlete/calendar/page.tsx');
  assert.match(homeSource, /getCalendarHref\('week', day, \{ place: 'workout', back: '\/athlete' \}\)/);
  // Every day from today on has its own Add; Plan a workout picks tomorrow once today is done.
  assert.match(homeSource, /day\.isoDate >= dashboard\.todayKey \?/);
  assert.match(weekSource, /aria-label=\{`Add a workout on \$\{day\.weekday\} \$\{day\.dateLabel\}`\}/);
  assert.match(homeSource, /doneToday\.length > 0 \? addDayKeys\(dashboard\.todayKey, 1\) : dashboard\.todayKey/);
  assert.match(calendarPageSource, /returnHref: parseCalendarReturn\(back\)/);
  for (const dialog of ['AddWorkoutDialog', 'AddPlanDialog']) {
    assert.match(await read(`app/(app)/athlete/calendar/${dialog}.tsx`), /router\.replace\(returnHref \?\? getCalendarHref\(view, day\), \{ scroll: false \}\)/);
  }
});

test('workout previews keep the originating page and share selection across the profile and block list', async () => {
  const [home, calendar, preview] = await Promise.all([
    read('components/HomeWeekDays.tsx'),
    read('app/(app)/athlete/calendar/AthleteCalendar.tsx'),
    read('components/WorkoutPreview.tsx'),
  ]);
  assert.match(home, /href=\{`\/athlete\/session\/\$\{preview\.workout\.id\}\?from=home`\}/);
  assert.match(calendar, /href=\{sessionHref\(preview\.session\.id, preview\.day\)\}/);
  assert.match(preview, /<SessionStructureProvider>\s*<SessionWorkoutProfileCard\b[\s\S]*?<SessionBlockList\b[\s\S]*?<\/SessionStructureProvider>/);
});

test('training plan editor picks workouts with the Calendar workout browser', async () => {
  const templatesClient = await read('components/TrainingTemplatesClient.tsx');
  const planDialog = await read('components/PlanWorkoutDialog.tsx');
  const templatesPage = await read('app/(app)/athlete/templates/page.tsx');
  const addWorkoutDialog = await read('app/(app)/athlete/calendar/AddWorkoutDialog.tsx');
  assert.match(templatesPage, /loadAddableWorkouts\(user\.id\)/);
  assert.match(templatesClient, /<PlanWorkoutDialog/);
  assert.match(templatesClient, /setPicker\(\{ kind: 'add', weekdays: \[weekday\] \}\)/);
  assert.match(templatesClient, /setPicker\(\{ kind: 'replace', weekday, currentKey: option\.workoutValue, entryKey: option\.key \}\)/);
  assert.match(templatesClient, /setPicker\(\{ kind: 'alternative', weekday, itemKey: item\.key/);
  assert.doesNotMatch(templatesClient, /<optgroup|Days for this workout/);
  for (const source of [planDialog, addWorkoutDialog]) assert.match(source, /<WorkoutBrowser/);
  assert.match(planDialog, /Which days of the week\?/);
});

test('a newly saved workout offers Add to Calendar right away', async () => {
  const workoutsClient = await read('components/WorkoutLibraryClient.tsx');
  assert.match(workoutsClient, /const NEW_WORKOUT_SAVED = 'Workout saved to My workouts\.'/);
  assert.match(workoutsClient, /scheduleId=\{newlySaved\?\.message === message \? newlySaved\.id : null\}/);
  assert.match(workoutsClient, /<ReturnHereLink href=\{myWorkoutScheduleHref\(scheduleId\)\}/);
});

test('Move workout uses the shared sheet dialog with quick days', async () => {
  const move = await read('components/SessionRescheduleAction.tsx');
  assert.match(move, /<AddDialogFrame\s+size="compact"\s+title="Move workout"/);
  assert.match(move, /\{ day: today, label: 'Today' \},\s+\{ day: tomorrow, label: 'Tomorrow' \}/);
  assert.match(move, /`Move to \$\{formatDay\(date\)\}`/);
  assert.doesNotMatch(move, /<dialog/);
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
