import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  addSessionEditorBlock,
  createEmptySessionEditorDraft,
  updateSessionEditorBlock,
  type SessionEditorDraft,
} from '../lib/session-editor.ts';
import {
  deserializeSessionSnapshot,
  projectSessionSnapshotJson,
  serializeSessionSnapshot,
  validateSessionSnapshotDraft,
} from '../lib/session-snapshot-service.ts';

function createDraft(): SessionEditorDraft {
  let draft = createEmptySessionEditorDraft({
    mode: 'planned',
    id: 11,
    athleteId: 7,
    scheduledDate: '2026-08-24',
    title: 'Threshold run',
    summary: 'Controlled work',
    athleteNotes: 'Legs felt ready.',
    rpe: 8,
  });
  draft = addSessionEditorBlock(draft, {
    kind: 'warmup',
    zone: 1,
    durationSec: 600,
    note: 'Easy start',
  });
  draft = addSessionEditorBlock(draft, {
    kind: 'work',
    zone: 4,
    durationSec: 900,
    reps: 2,
    target: { metric: 'power', mode: 'absolute', reference: null, low: 240, high: 250 },
    note: 'Hold form',
    skipped: true,
  });
  return updateSessionEditorBlock(draft, 0, { skipped: false });
}

test('schema stores one planned baseline payload and one latest actual payload', async () => {
  const schema = await readFile(path.join(process.cwd(), 'prisma/schema.prisma'), 'utf8');

  assert.match(schema, /plannedBaselineJson\s+String\?/);
  assert.match(schema, /rpe\s+Int\?/);
  assert.match(schema, /actualSnapshotJson\s+String\?/);
});

test('snapshot payload round-trips skipped blocks, notes, RPE, and schedule', () => {
  const draft = createDraft();
  const restored = deserializeSessionSnapshot('planned', serializeSessionSnapshot(draft));

  assert.ok(restored);
  assert.equal(restored?.scheduledDate, '2026-08-24');
  assert.equal(restored?.athleteNotes, 'Legs felt ready.');
  assert.equal(restored?.rpe, 8);
  assert.equal(restored?.blocks[1]?.skipped, true);
});

test('stored baseline snapshots retain workout details and drop unknown fields', () => {
  const legacy = { ...JSON.parse(serializeSessionSnapshot(createDraft())), retiredNote: 'Old cue', retiredOwnerId: 2 };
  const baseline = deserializeSessionSnapshot('planned', JSON.stringify(legacy));
  assert.ok(baseline);
  assert.equal(baseline.title, 'Threshold run');
  assert.equal(baseline.blocks[1].target?.low, 240);
  assert.equal(Object.hasOwn(baseline, 'retiredNote'), false);
  assert.equal(Object.hasOwn(baseline, 'retiredOwnerId'), false);
});

test('an actual equal to the baseline is not exposed as a second version', () => {
  const baseline = createDraft();
  const snapshots = projectSessionSnapshotJson(
    serializeSessionSnapshot(baseline),
    serializeSessionSnapshot({ ...baseline, mode: 'actual' }),
  );

  assert.equal(snapshots.baseline?.title, 'Threshold run');
  assert.equal(snapshots.actual, null);
});

test('a changed actual is exposed next to its baseline', () => {
  const baseline = createDraft();
  const actual = updateSessionEditorBlock(baseline, 0, { durationSec: 800 });
  const snapshots = projectSessionSnapshotJson(
    serializeSessionSnapshot(baseline),
    serializeSessionSnapshot({ ...actual, mode: 'actual', athleteNotes: 'Corrected result', rpe: 9 }),
  );

  assert.equal(snapshots.actual?.athleteNotes, 'Corrected result');
  assert.equal(snapshots.actual?.rpe, 9);
});

test('snapshot validation rejects out-of-range RPE and overlong notes', () => {
  const draft = createDraft();

  assert.equal(validateSessionSnapshotDraft({ ...draft, rpe: 11 }), 'RPE must be a whole number from 1 to 10.');
  assert.equal(validateSessionSnapshotDraft({ ...draft, athleteNotes: 'x'.repeat(2001) }), 'Your note is too long.');
  assert.equal(validateSessionSnapshotDraft(draft), null);
});

test('actual snapshots remain readable when a legacy session has no baseline', () => {
  const snapshots = projectSessionSnapshotJson(null, serializeSessionSnapshot({ ...createDraft(), mode: 'actual' }));

  assert.equal(snapshots.baseline, null);
  assert.equal(snapshots.actual?.mode, 'actual');
});

test('serialized source content is independent from later source mutation', () => {
  const source = createDraft();
  const copiedPayload = serializeSessionSnapshot({ ...source, id: 40 });
  const mutatedSource = updateSessionEditorBlock(source, 0, { durationSec: 1200 });

  assert.notEqual(mutatedSource.blocks[0]?.durationSec, deserializeSessionSnapshot('planned', copiedPayload)?.blocks[0]?.durationSec);
  assert.equal(deserializeSessionSnapshot('planned', copiedPayload)?.blocks[0]?.durationSec, 600);
});
