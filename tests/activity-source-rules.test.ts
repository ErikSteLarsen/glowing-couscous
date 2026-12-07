import test from 'node:test';
import assert from 'node:assert/strict';

import { addSessionEditorBlock, createEmptySessionEditorDraft } from '../lib/session-editor.ts';
import { serializeSessionSnapshot } from '../lib/session-snapshot-service.ts';
import { canCompareActivity, createSessionComparisonService } from '../lib/session-comparison-service.ts';
import { classifyCompliance } from '../lib/training-load.ts';
import { plannedMetrics } from '../lib/training-load-service.ts';

// Pins the three source decisions (Compare availability, planned-baseline fallback, Calendar
// compliance) for every activity source, with and without a stored plan baseline.
const baselineJson = serializeSessionSnapshot(addSessionEditorBlock(
  createEmptySessionEditorDraft({ mode: 'planned', id: 1, athleteId: 7, scheduledDate: '2026-11-05', title: 'Plan', summary: '' }),
  { kind: 'work', zone: 3, durationSec: 1200, note: '' },
));
const blocks = [{ kind: 'work', zone: 2, durationSec: 3600, sortOrder: 0 }];
const baselines = { absent: null, valid: baselineJson } as const;

const SOURCES = ['manual-paired', 'manual-unplanned', 'manual-actual', 'tcx-import', 'fit-import', 'gpx-import', 'file-import'] as const;

function decide(metricsSource: string, plannedBaselineJson: string | null) {
  const planned = plannedMetrics({ sport: 'BIKING', plannedBaselineJson, blocks: blocks as never }, { completed: true, metricsSource });
  return {
    compare: canCompareActivity({ metricsSource, plannedBaselineJson, plannedBlockCount: blocks.length }),
    planned: { durationSec: planned.durationSec, tss: planned.tss },
    compliance: classifyCompliance({
      status: 'completed', day: '2026-11-05', today: '2026-11-09',
      plannedDurationSec: planned.durationSec, plannedTss: planned.tss,
      actualDurationSec: planned.durationSec, actualTss: planned.tss, compliancePct: 0, metricsSource,
    }),
    // A Ride with no plan at all: neither a baseline nor blocks.
    compareWithoutBlocks: canCompareActivity({ metricsSource, plannedBaselineJson, plannedBlockCount: 0 }),
  };
}

// [Compare (with planned blocks), planned duration, Calendar state at explicit 0%, Compare without planned blocks]
type Row = [boolean, number, string, boolean];
const NO_PLAN_ROW = { absent: [false, 0, 'unplanned', false], valid: [false, 1200, 'duration-only', false] } satisfies Record<string, Row>;
const EXPECTED: Record<(typeof SOURCES)[number], Record<keyof typeof baselines, Row>> = {
  'manual-paired': NO_PLAN_ROW,
  'manual-unplanned': { absent: [false, 0, 'off', false], valid: [false, 1200, 'off', false] },
  'manual-actual': { absent: [true, 0, 'off', false], valid: [true, 1200, 'off', true] },
  'tcx-import': NO_PLAN_ROW,
  'fit-import': NO_PLAN_ROW,
  'gpx-import': NO_PLAN_ROW,
  // A modern Ride recording keeps its planned blocks, so its plan falls back to them.
  'file-import': { absent: [true, 3600, 'off', false], valid: [true, 1200, 'off', true] },
};

for (const source of SOURCES) {
  for (const [name, json] of Object.entries(baselines) as [keyof typeof baselines, string | null][]) {
    test(`${source} with ${name} baseline`, () => {
      const result = decide(source, json);
      assert.deepEqual([result.compare, result.planned.durationSec, result.compliance, result.compareWithoutBlocks], EXPECTED[source][name]);
    });
  }
}

test('Compare refuses totals-only activities and opens the rest', async () => {
  for (const metricsSource of SOURCES) {
    const db = { session: { findUnique: async () => ({ id: 1, athleteId: 7, plannedBaselineJson: baselineJson, blocks: [], activity: { actualSnapshotJson: null, metricsSource }, athlete: null }) } };
    const result = await createSessionComparisonService({ db: db as never }).loadComparison(7, 1);
    assert.equal(result.ok, EXPECTED[metricsSource].valid[0], metricsSource);
  }
});
