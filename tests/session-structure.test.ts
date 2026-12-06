import test from 'node:test';
import assert from 'node:assert/strict';
import { groupSessionStructure, describeStructureGroup, describeStructureSets, effortSetLabel, nestSessionStructure, type StructureBlock } from '../lib/session-structure.ts';

function block(id: number, kind = 'work', overrides: Partial<StructureBlock> = {}): StructureBlock {
  return { id, kind, zone: kind === 'work' ? 4 : 1, durationSec: kind === 'work' ? 600 : 120, reps: null, targetLabel: null, note: null, skipped: false, ...overrides };
}

test('four efforts with three pauses fold without inventing a final pause or losing block identity', () => {
  const blocks = [block(1, 'warmup'), block(2), block(3, 'pause'), block(4), block(5, 'pause'), block(6), block(7, 'pause'), block(8), block(9, 'cooldown')];
  const groups = groupSessionStructure(blocks);
  assert.equal(groups.length, 3);
  assert.equal(describeStructureGroup(groups[1]), '4 × 10m zone 4, 2m pause between efforts');
  assert.deepEqual(groups.flatMap((group) => group.blocks), blocks);
});

test('recovery after the final effort is described accurately', () => {
  const groups = groupSessionStructure([block(1), block(2, 'recovery'), block(3), block(4, 'recovery')]);
  assert.equal(describeStructureGroup(groups[0]), '2 × 10m zone 4, 2m recovery after each effort');
});

test('different targets, notes, skip state and relative basis do not become identical repetitions', () => {
  for (const change of [{ targetLabel: '4:10 /km' }, { note: 'Faster finish' }, { skipped: true }, { targetBasis: '90% FTP' }, { durationSec: 599 }, { reps: 2 }, { zone: 5 }]) {
    const blocks = [block(1), block(2, 'pause'), block(3, 'work', change)];
    assert.equal(groupSessionStructure(blocks).length, 3);
  }
});

test('multi-step repeats preserve the complete pattern and all originals', () => {
  const blocks = [block(1), block(2, 'work', { zone: 5 }), block(3, 'pause'), block(4), block(5, 'work', { zone: 5 }), block(6, 'pause')];
  const groups = groupSessionStructure(blocks);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].repeats, 2);
  assert.equal(groups[0].pattern.length, 3);
  assert.deepEqual(groups[0].blocks, blocks);
});

test('empty, single, skipped and stored-repetition structures remain truthful', () => {
  assert.deepEqual(groupSessionStructure([]), []);
  assert.equal(describeStructureGroup(groupSessionStructure([block(1, 'work', { reps: 4 })])[0]), '4 × 10m zone 4');
  assert.match(describeStructureGroup(groupSessionStructure([block(1, 'work', { skipped: true })])[0]), /skipped/);
  assert.equal(groupSessionStructure([block(1, 'warmup'), block(2, 'warmup')]).length, 2);
});

function threeSets(id = 1) {
  const blocks: StructureBlock[] = [];
  for (let set = 0; set < 3; set += 1) {
    for (let rep = 0; rep < 10; rep += 1) {
      blocks.push(block(id++, 'work', { zone: 5, durationSec: 60 }));
      if (rep < 9) blocks.push(block(id++, 'recovery', { durationSec: 15 }));
    }
    if (set < 2) blocks.push(block(id++, 'recovery', { durationSec: 180 }));
  }
  return blocks;
}

test('sets of intervals fold per set, never into a set that starts with the recovery between sets', () => {
  const blocks = threeSets();
  const groups = groupSessionStructure(blocks);
  assert.deepEqual(groups.map((group) => [group.repeats, group.blocks.length]), [[10, 19], [1, 1], [10, 19], [1, 1], [10, 19]]);
  assert.deepEqual(groups.flatMap((group) => group.blocks), blocks);
});

test('identical sets with the same recovery between them nest into one block named by its efforts', () => {
  const units = nestSessionStructure(groupSessionStructure([block(0, 'warmup'), ...threeSets(), block(99, 'cooldown')]));
  assert.deepEqual(units.map((unit) => unit.type), ['group', 'sets', 'group']);
  const sets = units[1];
  assert.ok(sets.type === 'sets');
  assert.equal(sets.sets.length, 3);
  assert.equal(sets.between.length, 2);
  assert.equal(`${sets.sets.length} × ${effortSetLabel(sets.sets[0])}`, '3 × 10 × 1m');
  assert.equal(describeStructureSets(sets.sets, sets.between), '3 × 10 × 1m zone 5, 15s recovery between efforts, 3m recovery between sets');
});

test('sets stored as reps on one block nest the same way', () => {
  const blocks = [block(1, 'work', { zone: 5, durationSec: 60, reps: 10 }), block(2, 'recovery', { durationSec: 180 }), block(3, 'work', { zone: 5, durationSec: 60, reps: 10 }), block(4, 'recovery', { durationSec: 180 }), block(5, 'work', { zone: 5, durationSec: 60, reps: 10 })];
  const units = nestSessionStructure(groupSessionStructure(blocks));
  assert.equal(units.length, 1);
  assert.ok(units[0].type === 'sets');
  assert.equal(`${units[0].sets.length} × ${effortSetLabel(units[0].sets[0])}`, '3 × 10 × 1m');
});

test('different sets or different recoveries between them stay separate', () => {
  const blocks = threeSets();
  blocks[blocks.length - 1] = block(500, 'work', { zone: 4, durationSec: 60 });
  assert.equal(nestSessionStructure(groupSessionStructure(blocks)).filter((unit) => unit.type === 'sets').length, 1, 'the changed third set does not join');
  const plain = nestSessionStructure(groupSessionStructure([block(1), block(2, 'recovery'), block(3), block(4, 'recovery'), block(5)]));
  assert.deepEqual(plain.map((unit) => unit.type), ['group'], 'one interval set is not a block of sets');
});
