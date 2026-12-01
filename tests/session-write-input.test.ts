import test from 'node:test';
import assert from 'node:assert/strict';
import { createAthleteSessionAdjustmentService } from '../lib/athlete-session-adjustment-service.ts';
import { createAthleteCompletionService } from '../lib/athlete-completion-service.ts';
import { addSessionEditorBlock, createEmptySessionEditorDraft } from '../lib/session-editor.ts';
import { sessionEditorInput } from '../lib/session-write-input.ts';

async function databaseAccess(): Promise<never> { throw new Error('Something went wrong. Reload the page and try again. reached the database'); }
const noSessionDatabase = {
  session: { findUnique: databaseAccess, update: databaseAccess },
  plan: { findFirst: databaseAccess, create: databaseAccess },
  block: { deleteMany: databaseAccess },
  activity: { upsert: databaseAccess, update: databaseAccess, delete: databaseAccess },
  $transaction: databaseAccess,
};
const adjustments = createAthleteSessionAdjustmentService({ db: noSessionDatabase });
const outcomes = createAthleteCompletionService({ db: noSessionDatabase });

const editor = addSessionEditorBlock(createEmptySessionEditorDraft({ mode: 'planned', title: 'Run', athleteId: 7, scheduledDate: '2026-11-17' }), { durationSec: 300 });

const primitives: unknown[] = [undefined, null, false, 3, 'draft', [], {}];
const invalidEditor = [
  ...primitives,
  { ...editor, title: 3 }, { ...editor, athleteNotes: [] },
  { ...editor, blocks: {} }, { ...editor, blocks: [null] },
  { ...editor, blocks: [{ ...editor.blocks[0], target: {} }] },
  { ...editor, blocks: [{ ...editor.blocks[0], durationSec: '300' }] },
];

for (const [name, save] of [
  ['planned adjustment', (input: unknown) => adjustments.savePlannedSession(7, 1, input)],
  ['actual correction', (input: unknown) => outcomes.saveActualOutcome(7, 1, input)],
] satisfies Array<[string, (input: unknown) => Promise<{ ok: boolean; status?: number }>]> ) {
  test(`${name} rejects malformed fields and targets without reading or mutating sessions`, async () => {
    for (const input of invalidEditor) {
      const result = await save(input);
      assert.equal(result.ok, false);
      assert.equal(result.status, 400);
    }
  });
}

test('transport ignores unrelated extra properties', () => {
  const parsed = sessionEditorInput.safeParse({ ...editor, extra: true, coachNotes: "old draft field" });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.deepEqual(parsed.data, editor);
});

test('transport does not round invalid durations into valid planned sessions', async () => {
  const result = await adjustments.savePlannedSession(7, 1, { ...editor, blocks: [{ ...editor.blocks[0], durationSec: 1.5 }] });
  assert.equal(result.ok, false);
  assert.equal(result.ok ? undefined : result.status, 400);
  assert.equal(result.ok ? undefined : result.error, 'Every block needs a duration.');
});
