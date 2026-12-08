import assert from 'node:assert/strict';
import test from 'node:test';

import { compactProfile, expandProfile } from '../lib/compact-profile.ts';
import { summarizeOwnedWorkout } from '../lib/owned-workout-summary.ts';
import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { createSessionEditorDraftFromPersisted } from '../lib/session-editor.ts';
import { describeWorkoutCard, toCommunityWorkoutCard, toOwnedWorkoutCard } from '../lib/workout-card.ts';
import { isWorkoutDraftRedundant } from '../lib/workout-recovery.ts';

const profile = { ...createEmptyPerformanceProfile(), cycling: { ftpWatts: 250, thresholdHrBpm: null } };
const power = (low: number, high: number) => ({ targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: low, targetHigh: high, targetLowDecimal: String(low), targetHighDecimal: String(high) });
const record = {
  id: 7,
  athleteId: 3,
  sport: 'BIKING',
  title: 'Over-unders',
  summary: 'Short lead.\n\nDetail only search reads.',
  athleteNotes: 'private',
  sportMetricsJson: JSON.stringify({ ftp: null, thresholdPaceSecPerKm: null, thresholdHr: null }),
  templateId: null,
  updatedAt: new Date('2026-12-07T10:00:00.000Z'),
  publishedAt: null,
  catalogWorkoutSlug: 'source-slug',
  blocks: [
    { id: 1, kind: 'warmup', zone: 2, durationSec: 600, reps: null, note: 'spin up', skipped: false, sortOrder: 0, ...power(45, 75) },
    { id: 2, kind: 'work', zone: 4, durationSec: 480, reps: 3, note: null, skipped: false, sortOrder: 1, ...power(95, 105) },
  ],
};
const fields = ['durationSec', 'id', 'intensityFactor', 'peakZone', 'profile', 'sport', 'summary', 'title', 'tss'];

test('a saved workout card carries what the card shows, without its blocks', () => {
  const summary = summarizeOwnedWorkout(record, profile);
  const card = toOwnedWorkoutCard(record, profile);
  assert.deepEqual(Object.keys(card).sort(), [...fields, 'catalogWorkoutSlug', 'contentKey', 'peakPct', 'publishedAt', 'updatedAt'].sort());
  assert.deepEqual(
    { durationSec: card.durationSec, tss: card.tss, intensityFactor: card.intensityFactor, peakZone: card.peakZone, peakPct: card.peakPct },
    { durationSec: summary.durationSec, tss: summary.tss, intensityFactor: summary.intensityFactor, peakZone: summary.peakZone, peakPct: Math.round(summary.maxPct) },
  );
  // Every repetition is still drawn, at the same positions and heights.
  const drawn = summary.profile.steps.map(({ startSec, durationSec, startPct, endPct, kind }) => ({ startSec, durationSec, startPct, endPct, kind }));
  assert.deepEqual(expandProfile(card.profile), drawn);
  assert.equal(card.profile.length, 4);
  assert.deepEqual(compactProfile(drawn), card.profile);
  assert.deepEqual(describeWorkoutCard(card).search, ['Over-unders', record.summary]);
});

test('a shared workout card sends nothing beyond the card to another athlete', () => {
  const card = toCommunityWorkoutCard({ ...record, author: 'Ada L.' }, profile);
  assert.deepEqual(Object.keys(card).sort(), [...fields, 'author'].sort());
  assert.doesNotMatch(JSON.stringify(card), /spin up|private|source-slug/);
});

test('draft recovery matches a draft against the card the way it matched the saved blocks', () => {
  const card = toOwnedWorkoutCard(record, profile);
  const baseline = record.updatedAt.toISOString();
  const redundant = (change: (draft: ReturnType<typeof createSessionEditorDraftFromPersisted>) => void) => {
    const draft = createSessionEditorDraftFromPersisted('create', { ...record, date: null, scheduledDate: null });
    change(draft);
    // Drafts round-trip through localStorage as JSON.
    return isWorkoutDraftRedundant({ resource: '7', baseline, payload: JSON.stringify({ draft, requestKey: '' }) }, [card]);
  };
  assert.equal(redundant(() => {}), true);
  assert.equal(redundant((draft) => { draft.title = ' Over-unders '; }), true, 'saving trims the title');
  assert.equal(redundant((draft) => { draft.blocks[1].target = { ...draft.blocks[1].target!, high: 106 }; }), false);
  assert.equal(redundant((draft) => { draft.blocks[0].note = 'spin up!'; }), false);
  assert.equal(redundant((draft) => { draft.blocks.reverse(); }), false);
  assert.equal(redundant((draft) => { draft.blocks[1].skipped = true; }), false);
  // The viewer's Profile changes what the card shows, never whether a draft changed anything.
  assert.equal(toOwnedWorkoutCard(record, null).contentKey, card.contentKey);
});
