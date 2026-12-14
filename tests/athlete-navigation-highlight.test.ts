import assert from 'node:assert/strict';
import test from 'node:test';
import { getPrimaryNavigation, isNavigationItemActive } from '../lib/app-navigation.ts';

function activeLabels(pathname: string) {
  const items = getPrimaryNavigation();
  return items.filter((item) => isNavigationItemActive(pathname, item, items)).map((item) => item.label);
}

test('Ride and ride details leave both collection pills inactive', () => {
  assert.deepEqual(activeLabels('/athlete'), []);
  assert.deepEqual(activeLabels('/athlete/session/42'), []);
  assert.deepEqual(activeLabels('/athlete/live/42'), []);
});

test('section pages keep their own highlight', () => {
  assert.deepEqual(activeLabels('/athlete/activity'), ['Activities']);
});
