import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SessionComparisonDialog } from '../../components/SessionComparisonDialog';
import { createEmptySessionEditorDraft } from '../../lib/session-editor';
import { Toggle } from '../../components/tempobuilder/Toggle';
import { SessionDeleteAction } from '../../components/SessionDeleteAction';
import { UnsavedRidesNotice } from '../../components/UnsavedRidesNotice';
import { RideClient } from '../../app/(app)/athlete/ride/[sessionId]/RideClient';
import { LiveSessionClient } from '../../app/(app)/athlete/live/[sessionId]/LiveSessionClient';
import { ShareLandingClient } from '../../app/share/[token]/ShareLandingClient';
import type { ExecutionStep } from '../../lib/athlete-execution';
import type { RideWorkout } from '../../lib/ride/ride-workout-service';
import { resolveBackTarget } from '../../lib/app-navigation';
import { ActivityFilterBar } from '../../app/(app)/athlete/activity/ActivityFilterBar';
import { parseActivityFilters } from '../../lib/activity-navigation';
import type { SharedWorkoutProjection } from '../../lib/share-link';
import { OnboardingFlow } from '../../app/(onboarding)/athlete/welcome/OnboardingFlow';

const rideWorkout: RideWorkout = {
  sessionId: 1, title: 'Indoor ride', plannedTss: 0, notPlanned: false, plannedDay: null,
  plan: {
    steps: [
      { id: 'warmup', kind: 'warmup', zone: 1, startSec: 0, durationSec: 2, lowWatts: null, highWatts: null, startWatts: null, endWatts: null },
      { id: 'steady', kind: 'work', zone: 2, startSec: 2, durationSec: 178, lowWatts: null, highWatts: null, startWatts: null, endWatts: null },
    ],
    totalSec: 180, ftpWatts: null,
  },
  steps: [
    { id: 'warmup', label: 'Warm-up', durationSec: 2, targetLabel: null, prescribedTarget: null, note: '' },
    { id: 'steady', label: 'Steady', durationSec: 178, targetLabel: null, prescribedTarget: null, note: '' },
  ],
};

window.fetch = async (input) => {
  const url = String(input);
  if (url.startsWith('/api/athlete/ride-checkpoints')) {
    return Response.json({ sessions: [{ id: 1, title: rideWorkout.title, status: 'planned' }] });
  }
  if (url.startsWith('/api/athlete/ride/workouts?')) {
    return Response.json({ choices: [{ id: 1, title: rideWorkout.title, source: 'planned', durationSec: 180 }] });
  }
  if (url === '/api/athlete/ride/workouts/1') {
    const edited = new URLSearchParams(location.search).has('edited-workout');
    const workout = edited ? {
      ...rideWorkout, plan: { ...rideWorkout.plan, steps: rideWorkout.plan.steps.slice(0, 1), totalSec: 2 },
      steps: rideWorkout.steps.slice(0, 1),
    } : rideWorkout;
    return Response.json({ workout });
  }
  return Response.json({
    baseline: createEmptySessionEditorDraft({ title: 'Planned run', mode: 'planned' }),
    actual: createEmptySessionEditorDraft({ title: 'Actual run', mode: 'actual' }),
  });
};

const sharedWorkout: SharedWorkoutProjection = {
  snapshotVersion: 1, sourceKind: 'session', sport: 'BIKING', title: 'Shared ride', summary: '',
  blocks: [{ kind: 'work', zone: 2, durationSec: 600, reps: null, target: null, note: '', skipped: false }],
  metrics: { durationSec: 600, tss: 8, segments: [] },
};

function Fixture() {
  const [checked, setChecked] = useState(false);
  const [deleted, setDeleted] = useState('');
  return <>
    <Toggle checked={checked} onChange={setChecked} label="Weekly summary" />
    <Toggle checked disabled onChange={setChecked} label="Disabled setting" />
    <SessionDeleteAction sessionId={1} title="Morning run" onDeleted={setDeleted} />
    <SessionComparisonDialog sessionId={1} />
    <output>{deleted}</output>
    <button>Outside control</button>
  </>;
}
const rideClient = (
  <RideClient
    userId={1}
    workout={new URLSearchParams(location.search).has('free') ? null : rideWorkout}
    ftpWatts={null}
    back={resolveBackTarget({ route: 'session-ride', sessionId: 1 })}
    linkOrigin={{ from: null, calendar: null }} heartRateMaxBpm={null}
  />
);
/** Unmounts the ride and mounts a new one in the same commit, as StrictMode and route remounts do. */
function RemountingRide() {
  const [mount, setMount] = useState(0);
  return <>
    <button type="button" onClick={() => setMount((count) => count + 1)}>Remount ride</button>
    <div key={mount}>{rideClient}</div>
  </>;
}
const root = document.getElementById('root');
const params = new URLSearchParams(location.search);
// The filters never change after load: a connection too slow to answer before the search debounce.
const activityFilters = parseActivityFilters(Object.fromEntries(params));
const liveSteps: ExecutionStep[] = [
  { id: 'warmup', label: 'Warm-up', durationSec: 60, targetLabel: '50% FTP', prescribedTarget: '50% FTP', note: 'Spin smoothly.' },
  { id: 'untimed', label: 'Cool-down', durationSec: 0, targetLabel: null, prescribedTarget: null, note: '' },
];
const onboarding = (
  <OnboardingFlow
    initialFtp={200}
    workouts={[{
      slug: 'first-ride', name: 'First ride', summary: 'A steady ride', durationSec: 660, averagePct: 65, tss: 8,
      steps: [
        { startSec: 0, durationSec: 60, startPct: 50, endPct: 50, kind: 'warmup' },
        { startSec: 60, durationSec: 600, startPct: 75, endPct: 75, kind: 'work' },
      ],
    }]}
    days={[{ key: '2026-12-11', weekday: 'Fri', label: 'Friday 11 December', dayOfMonth: 11, past: false, today: true }]}
    weekLabel="7–13 December"
    destination="/athlete"
  />
);
if (root) createRoot(root).render(location.pathname === '/athlete/activity' ? <>
  <ActivityFilterBar filters={activityFilters} />
  {/* Like next/link, the click is handled in the page. */}
  <a href="/athlete/activity?source=imported" onClick={(event) => event.preventDefault()}>Clear search and sport</a>
</> : (params.has('ride') || params.has('free')) ? (
  params.has('remount') ? <RemountingRide /> : rideClient
) : params.has('notice') ? <UnsavedRidesNotice userId={1} />
  : params.has('share') ? <ShareLandingClient token="shared" projection={sharedWorkout} isSignedIn />
  : params.has('onboarding') ? onboarding
  : params.has('live') ? <LiveSessionClient sessionId={2} blocks={liveSteps} isDone={false} title="Live ride" back={resolveBackTarget({ route: 'session-live', sessionId: 2 })} workoutHref="/athlete/session/2" /> : <Fixture />);
