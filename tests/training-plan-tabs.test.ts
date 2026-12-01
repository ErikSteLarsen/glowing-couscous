import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlanTab, trainingPlansHref } from '../lib/training-plan-tabs.ts';

test('training plan tabs honor the URL, then a built-in plan link, then your plan count', () => {
  assert.equal(resolvePlanTab('community', null, 0), 'community');
  assert.equal(resolvePlanTab('mine', 'base-week', 0), 'mine');
  assert.equal(resolvePlanTab(null, 'base-week', 3), 'built-in');
  assert.equal(resolvePlanTab('bogus', null, 2), 'mine');
  assert.equal(resolvePlanTab(null, null, 0), 'built-in');
  assert.equal(trainingPlansHref('community'), '/athlete/templates?tab=community');
  assert.equal(trainingPlansHref(), '/athlete/templates');
});
