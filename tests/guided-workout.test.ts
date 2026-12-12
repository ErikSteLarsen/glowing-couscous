import assert from 'node:assert/strict';
import test from 'node:test';

import { createEmptyPerformanceProfile } from '../lib/performance-profile.ts';
import { deriveSessionEditorMetrics, validateSessionEditorDraft } from '../lib/session-editor.ts';
import { GUIDED_DURATIONS, GUIDED_INTENSITIES, createGuidedCandidates, chooseGuidedCandidate, parseGuidedWorkoutInput, type GuidedHistory } from '../lib/guided-workout.ts';

const emptyHistory: GuidedHistory = {
  completedLast7Days: 0,
  completedLast28Days: 0,
  ridesLast28Days: 0,
  rideMedianMinutes: null,
  recentHighRpeDaysAgo: null,
  importedLast28Days: 0,
};

test('every guided option produces two valid, exact-length drafts', () => {
  for (const durationMinutes of GUIDED_DURATIONS) for (const intensity of GUIDED_INTENSITIES) for (const intervals of [false, true]) {
    const candidates = createGuidedCandidates({ durationMinutes, intensity, intervals }, createEmptyPerformanceProfile(), emptyHistory);
    assert.equal(candidates.length, 2);
    for (const { draft } of candidates) {
      assert.equal(validateSessionEditorDraft(draft), null);
      assert.equal(deriveSessionEditorMetrics(draft).durationSec, durationMinutes * 60);
      assert.equal(draft.scheduledDate, null);
      assert.equal(draft.sport, 'BIKING');
      if (intervals) assert.equal(draft.blocks.some((block) => block.kind === 'recovery'), true);
      if (intensity === 'hard' && !intervals) assert.equal(draft.blocks.filter((block) => block.zone === 4).reduce((sum, block) => sum + block.durationSec, 0) <= 18 * 60, true);
      assert.equal(draft.blocks.every((block) => block.target?.metric === 'rpe'), true);
    }
  }
});

test('profile-backed targets stay relative and user-specific', () => {
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = 250;
  const [candidate] = createGuidedCandidates({ durationMinutes: 45, intensity: 'steady', intervals: true }, profile, emptyHistory);
  assert.equal(candidate.draft.blocks.every((block) => block.target?.metric === 'power' && block.target.mode === 'relative'), true);
});

test('without FTP, maximum heart rate gives heart-rate targets', () => {
  const profile = createEmptyPerformanceProfile();
  profile.heartRateMaxBpm = 190;
  const [candidate] = createGuidedCandidates({ durationMinutes: 30, intensity: 'easy', intervals: false }, profile, emptyHistory);
  assert.equal(candidate.draft.blocks.every((block) => block.target?.metric === 'hr' && block.target.reference === 'max-hr'), true);
});

test('recent high effort selects a shorter or gentler fallback', () => {
  const history = { ...emptyHistory, recentHighRpeDaysAgo: 1, ridesLast28Days: 5 };
  const intervalCandidates = createGuidedCandidates({ durationMinutes: 45, intensity: 'hard', intervals: true }, null, history);
  assert.equal(chooseGuidedCandidate(intervalCandidates, history).id, 'short');
  const continuousCandidates = createGuidedCandidates({ durationMinutes: 45, intensity: 'hard', intervals: false }, null, history);
  assert.equal(chooseGuidedCandidate(continuousCandidates, history).id, 'progressive');
});

test('a requested duration longer than recent sessions selects a gentler structure', () => {
  const history = { ...emptyHistory, ridesLast28Days: 4, rideMedianMinutes: 30 };
  const candidates = createGuidedCandidates({ durationMinutes: 60, intensity: 'steady', intervals: true }, null, history);
  assert.equal(chooseGuidedCandidate(candidates, history).id, 'short');
});

test('guided input rejects invented settings', () => {
  assert.equal(parseGuidedWorkoutInput({ durationMinutes: 240, intensity: 'hard', intervals: true }), null);
  assert.equal(parseGuidedWorkoutInput({ durationMinutes: 45, intensity: 'maximal', intervals: true }), null);
  // An older client still sending a sport gets a ride.
  assert.deepEqual(parseGuidedWorkoutInput({ sport: 'RUNNING', durationMinutes: 45, intensity: 'easy', intervals: false }), { durationMinutes: 45, intensity: 'easy', intervals: false });
});
