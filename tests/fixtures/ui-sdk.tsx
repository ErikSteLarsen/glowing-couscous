import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SessionComparisonDialog } from '../../components/SessionComparisonDialog';
import { createEmptySessionEditorDraft } from '../../lib/session-editor';
import { Toggle } from '../../components/tempobuilder/Toggle';
import { SessionDeleteAction } from '../../components/SessionDeleteAction';
import { UnsavedRidesNotice } from '../../components/UnsavedRidesNotice';
import { RideClient } from '../../app/(app)/athlete/ride/[sessionId]/RideClient';
import { LiveSessionClient } from '../../app/(app)/athlete/live/[sessionId]/LiveSessionClient';
import type { ExecutionStep } from '../../lib/athlete-execution';
import type { RideWorkout } from '../../lib/ride/ride-workout-service';
import { resolveBackTarget } from '../../lib/app-navigation';

const rideWorkout: RideWorkout = {
  sessionId: 1, title: 'Indoor ride', plannedTss: 0, notPlanned: false, plannedDay: null,
  plan: {
    steps: [{ id: 'steady', kind: 'work', zone: 2, startSec: 0, durationSec: 180, lowWatts: null, highWatts: null, startWatts: null, endWatts: null }],
    totalSec: 180, ftpWatts: null,
  },
  steps: [{ id: 'steady', label: 'Steady', durationSec: 180, targetLabel: null, prescribedTarget: null, note: '' }],
};

window.fetch = async (input) => {
  const url = String(input);
  if (url.startsWith('/api/athlete/ride-checkpoints')) {
    return Response.json({ sessions: [{ id: 1, title: rideWorkout.title, status: 'planned' }] });
  }
  if (url.startsWith('/api/athlete/ride/workouts?')) {
    return Response.json({ choices: [{ id: 1, title: rideWorkout.title, source: 'planned', durationSec: 180 }] });
  }
  if (url === '/api/athlete/ride/workouts/1') return Response.json({ workout: rideWorkout });
  return Response.json({
    baseline: createEmptySessionEditorDraft({ title: 'Planned run', mode: 'planned' }),
    actual: createEmptySessionEditorDraft({ title: 'Actual run', mode: 'actual' }),
  });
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
const root = document.getElementById('root');
const params = new URLSearchParams(location.search);
const liveSteps: ExecutionStep[] = [
  { id: 'warmup', label: 'Warm-up', durationSec: 60, targetLabel: '50% FTP', prescribedTarget: '50% FTP', note: 'Spin smoothly.' },
  { id: 'untimed', label: 'Cool-down', durationSec: 0, targetLabel: null, prescribedTarget: null, note: '' },
];
if (root) createRoot(root).render((params.has('ride') || params.has('free')) ? (
  <RideClient
    userId={1}
    workout={params.has('free') ? null : rideWorkout}
    ftpWatts={null}
    back={resolveBackTarget({ route: 'session-ride', sessionId: 1 })}
    linkOrigin={{ from: null, calendar: null }} heartRateMaxBpm={null}
  />
) : params.has('notice') ? <UnsavedRidesNotice userId={1} />
  : params.has('live') ? <LiveSessionClient sessionId={2} blocks={liveSteps} isDone={false} title="Live ride" back={resolveBackTarget({ route: 'session-live', sessionId: 2 })} workoutHref="/athlete/session/2" /> : <Fixture />);
