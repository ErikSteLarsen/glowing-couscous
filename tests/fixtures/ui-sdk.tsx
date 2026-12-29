import { CollectionControls } from '../../components/library/CollectionToolbar';
import { useCollectionQuery } from '../../components/library/useCollectionQuery';
import { parseCatalogQuery } from '../../lib/workout-catalog/query';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createEmptySessionEditorDraft } from '../../lib/session-editor';
import { WorkoutProfileExplorer } from '../../components/WorkoutProfile';
import { buildWorkoutProfile } from '../../lib/workout-profile';
import { Toggle } from '../../components/tempo/Toggle';
import { UnsavedRidesNotice } from '../../components/UnsavedRidesNotice';
import { RideClient } from '../../app/(app)/athlete/ride/[sessionId]/RideClient';
import { LiveSessionClient } from '../../app/(app)/athlete/live/[sessionId]/LiveSessionClient';
import type { ExecutionStep } from '../../lib/athlete-execution';
import type { RideWorkout } from '../../lib/ride/ride-workout-service';
import { resolveBackTarget } from '../../lib/app-navigation';
import { ActivityFilterBar } from '../../app/(app)/athlete/activity/ActivityFilterBar';
import { parseActivityFilters } from '../../lib/activity-navigation';
import { OnboardingFlow } from '../../app/(onboarding)/athlete/welcome/OnboardingFlow';

const params = new URLSearchParams(location.search);
const rideWorkout: RideWorkout = {
  sessionId: 1, title: 'Indoor ride', plannedTss: 0,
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

if (params.has('courseTargets')) {
  Object.assign(rideWorkout.plan, { ftpWatts: 260 });
  Object.assign(rideWorkout.plan.steps[0], { startWatts: 140, endWatts: 140 });
  Object.assign(rideWorkout.plan.steps[1], { startWatts: 180, endWatts: 230 });
}

if (params.has('ergPrompt')) {
  Object.assign(rideWorkout.plan.steps[0], { durationSec: 90, startWatts: 265, endWatts: 265 });
  // A very gradual ramp still rounds to 265 W for long enough to trigger a false hint.
  Object.assign(rideWorkout.plan.steps[1], { startSec: 90, durationSec: 90, startWatts: 265, endWatts: 266 });
  for (const step of rideWorkout.steps) step.durationSec = 90;
}

const networkFetch = window.fetch.bind(window);
/** `?server`: rides kept online and ride saves go to the test's server instead of these stubs. */
const realServer = new URLSearchParams(location.search).has('server');
window.fetch = async (input, init) => {
  const url = String(input);
  if (realServer && (url.startsWith('/api/athlete/ride-drafts') || url === '/api/activity-imports')) return networkFetch(input, init);
  /** `?together`: who rides where comes from the test's server. */
  if (url === '/api/ride-together' && new URLSearchParams(location.search).has('together')) return networkFetch(input, init);
  if (url.startsWith('/api/athlete/ride-checkpoints')) {
    return Response.json({ sessions: [{ id: 1, title: rideWorkout.title, status: 'planned' }] });
  }
  if (url === '/api/athlete/ride/workouts') {
    return Response.json({ choices: [{ id: 1, title: rideWorkout.title , durationSec: 180 }] });
  }
  if (url === '/api/athlete/workouts/1/start') return Response.json({ sessionId: 1 });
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

function Fixture() {
  const [checked, setChecked] = useState(false);
  return <>
    <Toggle checked={checked} onChange={setChecked} label="Weekly summary" />
    <Toggle checked disabled onChange={setChecked} label="Disabled setting" />
    <button>Outside control</button>
  </>;
}
const rideClient = (
  <RideClient
    userId={1}
    workout={new URLSearchParams(location.search).has('free') ? null : rideWorkout}
    ftpWatts={null}
    back={resolveBackTarget({ route: 'session-ride', sessionId: 1 })}
    linkOrigin={{ from: null }} heartRateMaxBpm={null}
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
function WorkoutToolbar() {
  const [query, onChange] = useCollectionQuery(parseCatalogQuery(params), 'mine');
  const lengths = ['under-45', '45-75'] as const;
  const matches = lengths.filter((length) => !query.durations.length || query.durations.includes(length));
  return <CollectionControls id="mine" query={query} onChange={onChange} filters={['duration']}
    heading="Workouts" searchLabel="Search workouts" resultCount={matches.length} total={lengths.length} />;
}

const root = document.getElementById('root');
// The filters never change after load: a connection too slow to answer before the search debounce.
const activityFilters = parseActivityFilters(Object.fromEntries(params));
const liveSteps: ExecutionStep[] = [
  { id: 'warmup', label: 'Warm-up', durationSec: 60, targetLabel: '50% FTP', prescribedTarget: '50% FTP', note: 'Spin smoothly.' },
  { id: 'untimed', label: 'Cool-down', durationSec: 0, targetLabel: null, prescribedTarget: null, note: '' },
];
const onboarding = (
  <OnboardingFlow
    initialFtp={200}
    workout={{
      slug: 'first-ride', name: 'First ride', durationSec: 660,
      steps: [
        { startSec: 0, durationSec: 60, startPct: 50, endPct: 50, kind: 'warmup' },
        { startSec: 60, durationSec: 600, startPct: 75, endPct: 75, kind: 'work' },
      ],
    }}
    destination="/athlete"
  />
);
if (root) createRoot(root).render(params.has('workouts') ? <WorkoutToolbar /> : location.pathname === '/athlete/activity' ? <>
  <ActivityFilterBar filters={activityFilters} />
  {/* Like next/link, the click is handled in the page. */}
  <a href="/athlete/activity" onClick={(event) => event.preventDefault()}>Clear search</a>
</> : (params.has('ride') || params.has('free')) ? (
  params.has('remount') ? <RemountingRide /> : rideClient
) : params.has('notice') ? <UnsavedRidesNotice userId={1} />
  : params.has('profile') ? <WorkoutProfileExplorer label="Intensity" model={buildWorkoutProfile([
    { id: 1, kind: 'warmup', zone: 1, durationSec: 300, reps: null, target: null },
    { id: 2, kind: 'work', zone: 4, durationSec: 15, reps: 2, target: null, note: 'Spin smoothly.' },
  ])} />
  : params.has('onboarding') ? onboarding
  : params.has('live') ? <LiveSessionClient sessionId={2} blocks={liveSteps} isDone={false} title="Live ride" back={resolveBackTarget({ route: 'session-live', sessionId: 2 })} workoutHref="/athlete/session/2" /> : <Fixture />);
