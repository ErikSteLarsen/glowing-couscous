'use client';

import { useState } from 'react';
import { getSegmentedChoiceClassName } from '@/components/ui';
import type { RiderRef } from './use-ride-together';

/** Before the start: ride alone, or ask someone on the chosen route to ride together. */
export function JoinChoice({ riders, join, onJoin }: { riders: readonly RiderRef[]; join: RiderRef | null; onJoin: (rider: RiderRef | null) => void }) {
  const [joining, setJoining] = useState(false);
  if (!riders.length) return <p className="mt-2 text-xs text-[var(--text-muted)]">Nobody is riding this route right now.</p>;
  const open = joining || join !== null;
  return (
    <div className="mt-2">
      <div role="group" aria-label="Who to ride with" className="flex gap-2">
        <button type="button" aria-pressed={!open} className={`${getSegmentedChoiceClassName(!open)} min-h-11`} onClick={() => { setJoining(false); onJoin(null); }}>Ride on my own</button>
        <button type="button" aria-pressed={open} className={`${getSegmentedChoiceClassName(open)} min-h-11`} onClick={() => setJoining(true)}>Ride in a group</button>
      </div>
      {open && (
        <>
          <ul aria-label="Riding this route now" className="mt-2 flex max-h-24 flex-wrap gap-2 overflow-y-auto p-0.5">
            {riders.map(({ id, name }) => (
              <li key={id} className="min-w-0">
                <button type="button" aria-pressed={join?.id === id} className={`${getSegmentedChoiceClassName(join?.id === id, 'default', 'content')} min-h-11 max-w-full`} onClick={() => onJoin({ id, name })}>
                  <span className="truncate">{name}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-[var(--text-muted)]">{join ? `${join.name} is asked when your ride starts.` : 'Choose who to ride with. They get a request when your ride starts.'}</p>
        </>
      )}
    </div>
  );
}
