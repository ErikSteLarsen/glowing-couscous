import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SessionComparisonDialog } from '../../components/SessionComparisonDialog';
import { createEmptySessionEditorDraft } from '../../lib/session-editor';
import { Toggle } from '../../components/tempobuilder/Toggle';
import { SessionDeleteAction } from '../../components/SessionDeleteAction';
import { RideClient } from '../../app/(app)/athlete/ride/[sessionId]/RideClient';
import { LiveSessionClient } from '../../app/(app)/athlete/live/[sessionId]/LiveSessionClient';
import type { ExecutionStep } from '../../lib/athlete-execution';
import { resolveBackTarget } from '../../lib/app-navigation';

window.fetch = async () => new Response(JSON.stringify({
  baseline: createEmptySessionEditorDraft({ title: 'Planned run', mode: 'planned' }),
  actual: createEmptySessionEditorDraft({ title: 'Actual run', mode: 'actual' }),
}));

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
if (root) createRoot(root).render(params.has('ride') ? (
  <RideClient
    userId={1}
    workout={params.has('free') ? null : {
      sessionId: 1,
      title: 'Indoor ride',
      plan: {
        steps: [{ id: 'work:1', kind: 'work', zone: 2, startSec: 0, durationSec: 60, lowWatts: 155, highWatts: 155, startWatts: 155, endWatts: 155 }],
        totalSec: 60,
        ftpWatts: null,
      },
      steps: [{ id: 'work:1', label: 'Endurance', durationSec: 60, targetLabel: '155 W', prescribedTarget: '155 W', note: '' }],
      plannedTss: 0,
      notPlanned: false,
      plannedDay: null,
    }}
    ftpWatts={null}
    back={resolveBackTarget({ route: 'session-ride', sessionId: 1 })}
    linkOrigin={{ from: null, calendar: null }} heartRateMaxBpm={null}
  />
) : params.has('live') ? <LiveSessionClient sessionId={2} blocks={liveSteps} isDone={false} title="Live ride" back={resolveBackTarget({ route: 'session-live', sessionId: 2 })} workoutHref="/athlete/session/2" /> : <Fixture />);
