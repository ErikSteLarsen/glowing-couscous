import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getPrimaryNavigation,
  isFullScreenAthleteRoute,
  isNavigationItemActive,
  parseBackOrigin,
  profileActions,
  isProfileActionActive,
  resolveBackTarget,
  withBackOrigin,
} from '../lib/app-navigation.ts';

test('primary navigation has exactly Home, Workouts and Activities', () => {
  const items = getPrimaryNavigation();
  assert.deepEqual(items.map(({ label, href }) => [label, href]), [
    ['Home', '/athlete'],
    ['Workouts', '/athlete/workouts'],
    ['Activities', '/athlete/activity'],
  ]);
  for (const [path, active] of [
    ['/athlete', 'Home'], ['/athlete/workouts/community/2', 'Workouts'],
    ['/athlete/library/gentle-spin-30', 'Workouts'], ['/athlete/activity', 'Activities'],
    ['/athlete/library', null], ['/athlete/library/', null], ['/athlete/activity-old', null],
    ['/athlete/session/2', null], ['/settings', null], ['/profile', null],
  ] as const) {
    assert.deepEqual(items.filter((item) => isNavigationItemActive(path, item, items)).map(({ label }) => label), active ? [active] : [], path);
  }
});

test('existing full-screen routes keep the shell hidden', () => {
  for (const path of ['/athlete/ride/42', '/athlete/ride/free/', '/athlete/ride/send', '/athlete/live/42/', '/athlete/setup/ftp']) {
    assert.equal(isFullScreenAthleteRoute(path), true, path);
  }
  for (const path of ['/athlete', '/athlete/ride/freestyle', '/athlete/ride/42/edit', '/athlete/live/42/edit']) {
    assert.equal(isFullScreenAthleteRoute(path), false, path);
  }
});

const back = (href: string, destination: string) => ({ href, destination, label: `Back to ${destination}` });

test('session detail returns to every allowed origin', () => {
  const expected = {
    home: back('/athlete', 'Home'),
    activity: back('/athlete/activity', 'My activities'),
    library: back('/athlete/workouts?tab=library', 'Workouts'),
  };
  for (const [from, target] of Object.entries(expected)) {
    assert.deepEqual(resolveBackTarget({ route: 'session', from }), target, from);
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
  assert.deepEqual(resolveBackTarget({ route: 'library-workout', from: 'home' }), back('/athlete/workouts?tab=library', 'Workouts'));
});

test('origins are parsed against the route allowlist only', () => {
  assert.equal(parseBackOrigin('session', 'profile'), null);
  assert.equal(parseBackOrigin('session', 'toString'), null);
  assert.equal(parseBackOrigin('session', undefined), null);
  assert.equal(parseBackOrigin('library-workout', 'library'), 'library');
  assert.equal(parseBackOrigin('library-workout', 'ride'), null);
});

test('withBackOrigin appends from only when an origin is present', () => {
  assert.equal(withBackOrigin('/athlete/session/4', 'home'), '/athlete/session/4?from=home');
  assert.equal(withBackOrigin('/athlete/session/4', null), '/athlete/session/4');
  assert.equal(withBackOrigin('/athlete/session/4#session-description', 'activity'), '/athlete/session/4?from=activity#session-description');
});

test('Customize rider and bike follows Settings in the account menu', () => {
  const index = profileActions.findIndex(({ label }) => label === 'Settings');
  const customize = profileActions[index + 1];
  assert.equal(customize.label, 'Customize rider and bike');
  assert.equal(customize.href, '/customize');
  assert.ok('hint' in customize && customize.hint === 'Clothes, colors and wheels');
  assert.ok(isProfileActionActive('/customize', customize));
  assert.equal(isProfileActionActive('/settings', customize), false);
});
