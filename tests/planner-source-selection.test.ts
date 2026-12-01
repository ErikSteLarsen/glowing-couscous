import test from 'node:test';
import assert from 'node:assert/strict';

import { resolvePlannerSourceSelection } from '../lib/planner-source-selection.ts';

const catalog = { workoutIds: [12, 18], templateIds: [31, 42] };

test('planner source selection accepts listed workout and template ids', () => {
  assert.deepEqual(resolvePlannerSourceSelection('workout:12', catalog), { key: 'workout:12', tab: 'workout' });
  assert.deepEqual(resolvePlannerSourceSelection('template:42', catalog), { key: 'template:42', tab: 'template' });
});

test('planner source selection rejects malformed, unsafe, and unlisted ids', () => {
  for (const input of [undefined, ['workout:12'], 'workout:0', 'workout:01', 'template:1.5', 'template:9007199254740993', 'workout:31', 'workout:999', 'template:12', 'template:999', 'training-plan:12']) {
    assert.equal(resolvePlannerSourceSelection(input, catalog), null, String(input));
  }
});
