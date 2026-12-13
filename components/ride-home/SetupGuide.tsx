'use client';

import Link from 'next/link';
import { ArrowRight, Check, Laptop } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { setupCompletion, setupPath, setupSteps } from '@/lib/ride/setup-steps';
import { useBluetoothBlocker } from '@/lib/ride/use-bluetooth-blocker';

export function SetupGuide({ ftpWatts, stravaConnected, serverBluetooth }: { ftpWatts: number | null; stravaConnected: boolean; serverBluetooth: BluetoothBlocker | null }) {
  const trainer = usePairedTrainer();
  // On a device where no browser can pair (iPhone, iPad), that step waits for a computer and doesn't count here.
  const pairElsewhere = Boolean(useBluetoothBlocker(serverBluetooth)?.otherDevice) && !trainer;
  const completed = setupCompletion(Boolean(trainer), ftpWatts, stravaConnected);
  const counted = setupSteps.filter(({ id }) => !(pairElsewhere && id === 'trainer'));
  const count = counted.filter(({ id }) => completed[id]).length;
  if (count === counted.length) return null;

  return (
    <div className="workspace-container" data-awaiting-trainer={trainer === undefined && completed.ftp && completed.strava || undefined}>
      <aside className="ride-home__guide ride-glass" aria-labelledby="setup-guide-title">
        <div className="ride-home__guide-title">
          <h2 id="setup-guide-title">{count ? 'Finish setting up' : 'Get set up'}</h2>
          <p>{count} of {counted.length} done · each takes a minute</p>
          <div className="ride-home__meter" aria-hidden="true">
            {counted.map(({ id }) => <span key={id} data-done={completed[id] || undefined} />)}
          </div>
        </div>
        <ol className="ride-home__steps">
          {setupSteps.map(({ id, title }, index) => {
            const elsewhere = pairElsewhere && id === 'trainer';
            return (
              <li key={id}>
                <Link href={setupPath(id)} className={`ride-home__step ${buttonFocusClassName}`}
                  data-done={completed[id] || undefined} data-elsewhere={elsewhere || undefined}>
                  <b aria-hidden="true">{completed[id] ? <Check size={13} strokeWidth={2.4} /> : elsewhere ? <Laptop size={13} /> : index + 1}</b>
                  {elsewhere ? <span>{title} <small>on a computer</small></span> : title}
                  {completed[id] ? <span className="sr-only"> (done)</span> : <ArrowRight size={14} aria-hidden="true" />}
                </Link>
              </li>
            );
          })}
        </ol>
      </aside>
    </div>
  );
}
