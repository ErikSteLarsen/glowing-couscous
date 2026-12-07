import test from 'node:test';
import assert from 'node:assert/strict';

import { readFile } from 'node:fs/promises';
import { createExecutionSteps } from '../lib/athlete-execution.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createRideWorkoutService } from '../lib/ride/ride-workout-service.ts';
import { canStartWorkout } from '../lib/workout-start.ts';

const FULL_PROFILE = JSON.stringify({ heartRateMaxBpm: 190, cycling: { ftpWatts: 250 } });

const COMPLETED_ACTIVITY = {
  id: 5, metricsSource: 'ride-recorder', importedSessionStatus: null, durationSec: 900, distanceMeters: null, rpe: null, notes: null,
  compliancePct: null, rideExecutionJson: null, tss: 60, loadTss: 60, updatedAt: new Date(0), startedAt: null, completedAt: null, sourceTimezoneOffsetMinutes: null,
};

type Scenario = { status?: string; date?: Date | null; source?: string; athleteId?: number; profile?: string | null; activity?: object | null; missing?: boolean };

/** A Prisma stand-in for one athlete (id 7) and one bike workout (id 42) that counts every query. */
function fakeDb({ status = 'planned', date = new Date('2026-11-10T08:00:00'), source = 'athlete', athleteId = 7, profile = FULL_PROFILE, activity = null, missing = false }: Scenario = {}) {
  const queries: string[] = [];
  const db = {
    user: {
      async findUnique({ where }: { where: { id: number } }) {
        queries.push('user.findUnique');
        return where.id === 7 ? { id: 7, name: 'Mara', email: 'mara@example.test', prefsJson: null, performanceProfileJson: profile, updatedAt: new Date(0) } : null;
      },
    },
    session: {
      async findUnique() {
        queries.push('session.findUnique');
        if (missing) return null;
        return {
          id: 42, athleteId, date, source, title: 'Sweet spot', sport: 'BIKING', summary: null, status, adjusted: false, timeLabel: null,
          athleteNotes: null, plannedBaselineJson: null, activity, athlete: { id: athleteId, name: 'Mara' },
          blocks: [
            { id: 1, kind: 'work', zone: 3, durationSec: 600, reps: null, targetType: 'power', targetMode: 'relative', targetReference: 'ftp', targetLow: 88, targetHigh: 92, note: null, skipped: false, sortOrder: 0 },
            { id: 2, kind: 'recovery', zone: 1, durationSec: 300, reps: null, targetType: 'power', targetMode: 'absolute', targetReference: null, targetLow: 120, targetHigh: 140, note: null, skipped: false, sortOrder: 1 },
          ],
        };
      },
    },
  };
  return { db: db as never, queries };
}

/** The Live page's server read and decision, in the order the page makes it. */
async function liveEntry(scenario: Scenario) {
  const { db, queries } = fakeDb(scenario);
  const athlete = createAthleteService({ db });
  const detail = await athlete.loadSessionDetail(7, 42, { includeUnsaved: true });
  if (!detail) return { outcome: 'missing', queries };
  const profile = detail.performanceProfile;
  if (detail.session.status === 'skipped') return { outcome: 'skipped', queries };
  const { status, sport, title, durationSec } = detail.session;
  const steps = createExecutionSteps(detail.session.editor.blocks, sport, profile);
  const workout = { title, sport, status, durationSec, hasSteps: steps.length > 0 };
  if (status !== 'completed' && !canStartWorkout(workout)) return { outcome: 'no-steps', queries };
  return { outcome: 'live', isDone: status === 'completed', unsaved: detail.session.unsaved, steps: steps.map((step) => [step.durationSec, step.targetLabel?.replace(/\s/g, ' ')]), queries };
}

async function rideEntry(scenario: Scenario) {
  const { db, queries } = fakeDb(scenario);
  const load = await createRideWorkoutService({ db, athlete: createAthleteService({ db }) }).load(7, 42);
  const summary = load.ok
    ? { ok: true, heartRateMaxBpm: load.heartRateMaxBpm, watts: load.workout.plan.steps.map((step) => [step.lowWatts, step.highWatts]), notPlanned: load.workout.notPlanned, plannedDay: load.workout.plannedDay }
    : load;
  return { summary, queries };
}

const FTP_STEPS = [[600, '88-92% FTP – 220-230 W'], [300, '120-140 W']];
// One owner read and one session read; Live and Ride used to read the account a second time.
const READS = ['user.findUnique', 'session.findUnique'];

const scenarios: Array<[string, Scenario, object, object]> = [
  ['a planned workout', {}, { outcome: 'live', isDone: false, unsaved: false, steps: FTP_STEPS }, { ok: true, heartRateMaxBpm: 190, watts: [[220, 230], [120, 140]], notPlanned: false, plannedDay: '2026-11-10' }],
  ['a missing workout', { missing: true }, { outcome: 'missing' }, { ok: false, reason: 'missing' }],
  ['another athlete\'s workout', { athleteId: 8 }, { outcome: 'missing' }, { ok: false, reason: 'missing' }],
  ['a skipped workout', { status: 'skipped' }, { outcome: 'skipped' }, { ok: false, reason: 'skipped', title: 'Sweet spot', sessionId: 42 }],
  // Live opens a completed workout as done; Ride refuses it.
  ['a completed workout', { status: 'completed', activity: COMPLETED_ACTIVITY }, { outcome: 'live', isDone: true, unsaved: false, steps: FTP_STEPS }, { ok: false, reason: 'completed', title: 'Sweet spot', sessionId: 42 }],
  ['an unscheduled started workout', { date: null, source: 'athlete-started' }, { outcome: 'live', isDone: false, unsaved: true, steps: FTP_STEPS }, { ok: true, heartRateMaxBpm: 190, watts: [[220, 230], [120, 140]], notPlanned: true, plannedDay: null }],
  ['a Profile without thresholds', { profile: null }, { outcome: 'live', isDone: false, unsaved: false, steps: [[600, '88-92% FTP'], [300, '120-140 W']] }, { ok: true, heartRateMaxBpm: null, watts: [[null, null], [120, 140]], notPlanned: false, plannedDay: '2026-11-10' }],
];

for (const [name, scenario, live, ride] of scenarios) {
  test(`Live and Ride load ${name} with the owner's Profile`, async () => {
    const { queries: liveQueries, ...liveResult } = await liveEntry(scenario);
    assert.deepEqual(liveResult, live);
    assert.deepEqual(liveQueries, READS);
    const { queries: rideQueries, summary } = await rideEntry(scenario);
    assert.deepEqual(summary, ride);
    assert.deepEqual(rideQueries, READS);
  });
}

test('the Live page reads the Profile from the session detail, not a second account read', async () => {
  const page = await readFile(new URL('../app/(app)/athlete/live/[sessionId]/page.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /accountService|getAccount/);
  assert.match(page, /createExecutionSteps\(detail\.session\.editor\.blocks, sport, detail\.performanceProfile\)/);
});
