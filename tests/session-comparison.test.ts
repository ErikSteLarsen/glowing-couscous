import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  addSessionEditorBlock,
  createEmptySessionEditorDraft,
  updateSessionEditorBlock,
} from '../lib/session-editor.ts';
import { serializeSessionSnapshot } from '../lib/session-snapshot-service.ts';
import { createSessionComparisonService } from '../lib/session-comparison-service.ts';

function createDrafts() {
  let baseline = addSessionEditorBlock(
    createEmptySessionEditorDraft({
      mode: 'planned',
      id: 40,
      athleteId: 7,
      scheduledDate: '2026-08-24',
      title: 'Planned baseline',
      summary: 'Original plan',
    }),
    { kind: 'work', zone: 3, durationSec: 900, note: 'Original work' },
  );
  baseline = updateSessionEditorBlock(baseline, 0, { durationSec: 600 });
  const actual = updateSessionEditorBlock({ ...baseline, mode: 'actual', athleteNotes: 'Stopped early.' }, 0, {
    durationSec: 300,
    skipped: true,
  });
  return { baseline, actual };
}

function createDb(actualSnapshotJson: string | null) {
  const { baseline } = createDrafts();
  const db = {
    session: {
      async findUnique() {
        return {
          id: 40,
          athleteId: 7,
          coachBaselineJson: serializeSessionSnapshot(baseline),
          activity: actualSnapshotJson ? { actualSnapshotJson } : null,
          athlete: null,
        };
      },
    },
  };
  return { db, baseline };
}

test('comparison exposes separate baseline and actual drafts for the athlete', async () => {
  const { actual } = createDrafts();
  const { db } = createDb(serializeSessionSnapshot(actual));
  const service = createSessionComparisonService({ db: db as never });

  const athlete = await service.loadComparison(7, 40);

  assert.equal(athlete.ok, true);
  assert.equal(athlete.baseline?.title, 'Planned baseline');
  assert.equal(athlete.actual?.athleteNotes, 'Stopped early.');
  assert.equal(athlete.actual?.blocks[0]?.skipped, true);
  assert.equal(athlete.hasDifference, true);
});

test('comparison hides equal actuals, supports missing baselines, and rejects unrelated users', async () => {
  const { baseline } = createDrafts();
  const equalDb = createDb(serializeSessionSnapshot({ ...baseline, mode: 'actual' }));
  const equalService = createSessionComparisonService({ db: equalDb.db as never });
  const equal = await equalService.loadComparison(7, 40);
  assert.equal(equal.ok, true);
  assert.equal(equal.actual, null);
  assert.equal(equal.hasDifference, false);

  const missingBaselineDb = {
    session: {
      async findUnique() {
        return {
          id: 40,
          athleteId: 7,
          coachBaselineJson: null,
          activity: { actualSnapshotJson: serializeSessionSnapshot({ ...baseline, mode: 'actual' }) },
          athlete: null,
        };
      },
    },
  };
  const missing = await createSessionComparisonService({ db: missingBaselineDb as never }).loadComparison(7, 40);
  assert.equal(missing.ok, true);
  if (!missing.ok) return;
  assert.equal(missing.baseline, null);
  assert.ok(missing.actual);

  assert.deepEqual(await equalService.loadComparison(8, 40), {
    ok: false,
    status: 404,
    error: 'Workout not found.',
  });
});

test('summary-only activity comparison does not expose a structured actual draft', async () => {
  const { actual } = createDrafts();
  const summaryDb = {
    session: {
      async findUnique() {
        return {
          id: 40,
          athleteId: 7,
          coachBaselineJson: serializeSessionSnapshot(actual),
          activity: { actualSnapshotJson: null, metricsSource: 'manual-paired' },
          athlete: null,
        };
      },
    },
  };
  assert.deepEqual(await createSessionComparisonService({ db: summaryDb as never }).loadComparison(7, 40), {
    ok: false,
    status: 404,
    error: 'There’s nothing to compare for an activity that only has totals.',
  });
});

test('the comparison route and history outcomes keep comparison access', async () => {
  const athleteRoute = await readFile(path.join(process.cwd(), 'app/api/athlete/sessions/[sessionId]/comparison/route.ts'), 'utf8');
  const dialog = await readFile(path.join(process.cwd(), 'components/SessionComparisonDialog.tsx'), 'utf8');
  const athleteDetail = await readFile(path.join(process.cwd(), 'app/(app)/athlete/session/[sessionId]/SessionDetailClient.tsx'), 'utf8');
  const activityPage = await readFile(path.join(process.cwd(), 'app/(app)/athlete/activity/page.tsx'), 'utf8');

  assert.match(athleteRoute, /requireAthlete/);
  assert.match(athleteRoute, /loadComparison/);
  assert.doesNotMatch(dialog, /coach/i);
  assert.match(dialog, /`\/api\/athlete\/sessions\/\$\{sessionId\}\/comparison`/);
  assert.match(dialog, /aria-label="Show plan or result"/);
  assert.match(dialog, /<dialog/);
  assert.match(dialog, /showModal\(\)/);
  assert.match(dialog, /Loading comparison/);
  assert.match(dialog, /Close comparison/);
  assert.match(athleteDetail, /SessionComparisonDialog/);
  assert.match(activityPage, /`\/athlete\/session\/\$\{activity\.sessionId\}\?from=activity`/);
});
