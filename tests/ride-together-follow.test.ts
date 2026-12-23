import assert from 'node:assert/strict';
import test from 'node:test';
import { suggestedAlias } from '../components/ride/together/alias.ts';
import { groupShift, joined } from '../components/ride/together/follow-group.ts';
import { slotBehindM } from '../lib/ride-together/formation.ts';

const state = {
  running: true, online: true, ownId: 2, group: [1, 2], arriving: false,
  own: { roadM: 100, speedMps: 8 }, leader: { roadM: 120, speedMps: 8 }, lapM: 1000,
};

test('only a running, online follower with news of the leader is moved', () => {
  assert.equal(groupShift({ ...state, running: false }), null);
  assert.equal(groupShift({ ...state, online: false }), null);
  assert.equal(groupShift({ ...state, ownId: 1 }), null);
  assert.equal(groupShift({ ...state, ownId: null }), null);
  assert.equal(groupShift({ ...state, group: [] }), null);
  assert.equal(groupShift({ ...state, leader: null }), null);
});

test('a follower glides when near and hops when far behind', () => {
  const near = groupShift(state);
  assert.ok(near && !near.hop && near.metres > 0);
  assert.equal(groupShift({ ...state, leader: { roadM: 400, speedMps: 8 } })?.hop, true);
});

test('a rider just let in is put in their place at once, the short way round the lap', () => {
  assert.deepEqual(groupShift({ ...state, arriving: true }), { metres: 20 - slotBehindM(1), hop: true });
  assert.deepEqual(groupShift({ ...state, arriving: true, leader: { roadM: 1090, speedMps: 0 } }), { metres: -10 - slotBehindM(1), hop: true });
});

test('a yes is seen when the asked rider leads or rides ahead in the group', () => {
  assert.equal(joined(1, [1, 2], 2), true);
  assert.equal(joined(3, [1, 3, 2], 2), true);
  assert.equal(joined(1, [], 2), false);
  assert.equal(joined(1, [2, 1], 2), false);
});

test('the suggested name is the first name, or nothing when it can’t be shown', () => {
  assert.equal(suggestedAlias('Kari Nordmann'), 'Kari');
  assert.equal(suggestedAlias('x'), '');
  assert.equal(suggestedAlias(''), '');
});
