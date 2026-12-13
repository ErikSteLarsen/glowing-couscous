'use client';

import Link from 'next/link';
import { ArrowRight, Check } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import { setupCompletion, setupPath, setupSteps } from '@/lib/ride/setup-steps';

export function SetupGuide({ ftpWatts, stravaConnected }: { ftpWatts: number | null; stravaConnected: boolean }) {
  const trainer = usePairedTrainer();
  const completed = setupCompletion(Boolean(trainer), ftpWatts, stravaConnected);
  const count = setupSteps.filter(({ id }) => completed[id]).length;
  if (count === setupSteps.length) return null;

  return (
    <div className="workspace-container" data-awaiting-trainer={trainer === undefined && completed.ftp && completed.strava || undefined}>
      <aside className="ride-home__guide ride-glass" aria-labelledby="setup-guide-title">
        <div className="ride-home__guide-title">
          <h2 id="setup-guide-title">{count ? 'Finish setting up' : 'Get set up'}</h2>
          <p>{count} of {setupSteps.length} done · each takes a minute</p>
          <div className="ride-home__meter" aria-hidden="true">
            {setupSteps.map(({ id }) => <span key={id} data-done={completed[id] || undefined} />)}
          </div>
        </div>
        <ol className="ride-home__steps">
          {setupSteps.map(({ id, title }, index) => (
            <li key={id}>
              <Link href={setupPath(id)} className={`ride-home__step ${buttonFocusClassName}`} data-done={completed[id] || undefined}>
                <b aria-hidden="true">{completed[id] ? <Check size={13} strokeWidth={2.4} /> : index + 1}</b>
                {title}
                {completed[id] ? <span className="sr-only"> (done)</span> : <ArrowRight size={14} aria-hidden="true" />}
              </Link>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  );
}
