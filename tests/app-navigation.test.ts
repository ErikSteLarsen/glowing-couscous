import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPrimaryNavigation,
  isNavigationItemActive,
  parseBackOrigin,
  resolveBackTarget,
  withBackOrigin,
} from '../lib/app-navigation.ts';

test('activity navigation also covers activity imports', () => {
  const history = getPrimaryNavigation().find((item) => item.href === '/athlete/activity');
  assert.deepEqual(history, {
    label: 'My activities',
    description: 'Recorded, imported and logged',
    href: '/athlete/activity',
    matchPrefix: '/athlete/activity',
    activeMatchPrefixes: ['/athlete/import'],
  });
});

test('catalog detail and schedule belong to Workouts in the navigation', () => {
  const items = getPrimaryNavigation();
  assert.ok(items.some((item) => item.href === '/athlete/templates'));
  assert.equal(items.some((item) => item.href === '/athlete/library'), false);
  const workouts = items.find((item) => item.label === 'Workouts');
  assert.ok(workouts);
  assert.equal(workouts.description, 'Yours & public library');
  for (const path of ['/athlete/library', '/athlete/library/']) {
    assert.equal(items.some((item) => isNavigationItemActive(path, item, items)), false);
  }
  for (const path of ['/athlete/workouts', '/athlete/library/gentle-spin-30', '/athlete/library/gentle-spin-30/schedule']) {
    assert.deepEqual(items.filter((item) => isNavigationItemActive(path, item, items)), [workouts]);
  }
});

const back = (href: string, destination: string) => ({ href, destination, label: `Back to ${destination}` });

test('session detail returns to every allowed origin', () => {
  const expected = {
    home: back('/athlete', 'Home'),
    calendar: back('/athlete/calendar', 'Calendar'),
    planner: back('/athlete/calendar', 'Calendar'),
    activity: back('/athlete/activity', 'My activities'),
    imports: back('/athlete/import', 'Import'),
    library: back('/athlete/workouts?tab=library', 'Workouts'),
  };
  for (const [from, target] of Object.entries(expected)) {
    assert.deepEqual(resolveBackTarget({ route: 'session', from }), target, from);
  }
});

test('session detail falls back to Calendar without a valid origin', () => {
  assert.deepEqual(resolveBackTarget({ route: 'session' }), back('/athlete/calendar', 'Calendar'));
  for (const from of ['unknown', 'profile', '__proto__', 'constructor', 'https://evil.example', '//evil.example', '']) {
    assert.deepEqual(resolveBackTarget({ route: 'session', from }), back('/athlete/calendar', 'Calendar'), from);
  }
});

test('live and ride pages return to their session and keep only a valid origin', () => {
  assert.deepEqual(resolveBackTarget({ route: 'session-live', sessionId: 7, from: 'home' }), back('/athlete/session/7?from=home', 'Workout'));
  assert.deepEqual(resolveBackTarget({ route: 'session-ride', sessionId: 7, from: 'library' }), back('/athlete/session/7?from=library', 'Workout'));
  assert.deepEqual(resolveBackTarget({ route: 'session-ride', sessionId: 7, from: 'ride' }), back('/athlete/session/7', 'Workout'));
  assert.deepEqual(resolveBackTarget({ route: 'session-ride', sessionId: 7 }), back('/athlete/session/7', 'Workout'));
  assert.deepEqual(resolveBackTarget({ route: 'session-live', sessionId: 7, from: '//evil.example' }), back('/athlete/session/7', 'Workout'));
});

test('library workout returns to the Workouts public tab', () => {
  assert.deepEqual(resolveBackTarget({ route: 'library-workout', from: 'ride' }), back('/athlete/workouts?tab=library', 'Workouts'));
  assert.deepEqual(resolveBackTarget({ route: 'library-workout', from: 'library' }), back('/athlete/workouts?tab=library', 'Workouts'));
  assert.deepEqual(resolveBackTarget({ route: 'library-workout' }), back('/athlete/workouts?tab=library', 'Workouts'));
  assert.deepEqual(resolveBackTarget({ route: 'library-workout', from: 'calendar' }), back('/athlete/workouts?tab=library', 'Workouts'));
});

test('import returns to Settings, Profile or Activity', () => {
  assert.deepEqual(resolveBackTarget({ route: 'import', from: 'profile' }), back('/profile', 'Profile'));
  assert.deepEqual(resolveBackTarget({ route: 'import', from: 'settings' }), back('/settings#connections', 'Settings'));
  assert.deepEqual(resolveBackTarget({ route: 'import', from: 'activity' }), back('/athlete/activity', 'My activities'));
  assert.deepEqual(resolveBackTarget({ route: 'import' }), back('/athlete/activity', 'My activities'));
  assert.deepEqual(resolveBackTarget({ route: 'import', from: 'ride' }), back('/athlete/activity', 'My activities'));
});

test('origins are parsed against the route allowlist only', () => {
  assert.equal(parseBackOrigin('session', 'planner'), 'planner');
  assert.equal(parseBackOrigin('session', 'profile'), null);
  assert.equal(parseBackOrigin('session', 'toString'), null);
  assert.equal(parseBackOrigin('session', undefined), null);
  assert.equal(parseBackOrigin('import', 'profile'), 'profile');
  assert.equal(parseBackOrigin('library-workout', 'library'), 'library');
  assert.equal(parseBackOrigin('library-workout', 'ride'), null);
});

test('withBackOrigin appends from only when an origin is present', () => {
  assert.equal(withBackOrigin('/athlete/session/4', 'home'), '/athlete/session/4?from=home');
  assert.equal(withBackOrigin('/athlete/session/4', null), '/athlete/session/4');
  assert.equal(withBackOrigin('/athlete/import#strava', 'profile'), '/athlete/import?from=profile#strava');
});

test('Back to Calendar returns to the week or month the workout was opened from', () => {
  assert.equal(
    withBackOrigin('/athlete/session/4', 'calendar', 'week:2026-12-17'),
    '/athlete/session/4?from=calendar&calendar=week:2026-12-17',
  );
  assert.deepEqual(
    resolveBackTarget({ route: 'session', from: 'calendar', calendar: 'week:2026-12-17' }),
    back('/athlete/calendar?view=week&date=2026-12-17', 'Calendar'),
  );
  assert.deepEqual(
    resolveBackTarget({ route: 'session', from: 'calendar', calendar: 'month:2026-12-10' }),
    back('/athlete/calendar?view=month&date=2026-12-10', 'Calendar'),
  );
  // The parent fallback is Calendar too, so a bare place still counts.
  assert.deepEqual(resolveBackTarget({ route: 'session', calendar: 'week:2026-12-17' }), back('/athlete/calendar?view=week&date=2026-12-17', 'Calendar'));
  assert.deepEqual(
    resolveBackTarget({ route: 'session-live', sessionId: 7, from: 'calendar', calendar: 'week:2026-12-17' }),
    back('/athlete/session/7?from=calendar&calendar=week:2026-12-17', 'Workout'),
  );
});

test('a Calendar place is ignored when invalid or the origin is not the Calendar', () => {
  for (const calendar of ['week:2026-02-30', 'year:2026-12-17', 'week:https://evil.example', 'week:', '']) {
    assert.deepEqual(resolveBackTarget({ route: 'session', from: 'calendar', calendar }), back('/athlete/calendar', 'Calendar'), calendar);
    assert.equal(withBackOrigin('/athlete/session/4', 'calendar', calendar), '/athlete/session/4?from=calendar', calendar);
  }
  assert.deepEqual(resolveBackTarget({ route: 'session', from: 'home', calendar: 'week:2026-12-17' }), back('/athlete', 'Home'));
  assert.equal(withBackOrigin('/athlete/session/4', 'home', 'week:2026-12-17'), '/athlete/session/4?from=home');
});
