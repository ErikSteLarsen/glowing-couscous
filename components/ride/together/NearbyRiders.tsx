'use client';

import { useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import { gapText } from '@/lib/ride-together/display';
import type { NearbyRider, RideTogether, RiderRef } from './use-ride-together';

const SHOWN = 4;
const action = `min-h-11 min-w-11 rounded-md px-2 text-xs font-medium text-white control-hover:bg-white/10 disabled:opacity-50 ${buttonFocusClassName}`;

function status({ state, riding, nearby }: RideTogether) {
  if (state === 'replaced') return 'Riding on another device';
  if (state === 'stopped') return 'Offline';
  if (state === 'resting') return 'Resting until you ride';
  if (state !== 'online') return 'Connecting…';
  if (!nearby.length) return 'Nobody else here yet';
  return `${riding} riding here`;
}

const byRoad = (a: NearbyRider, b: NearbyRider) => b.gapM - a.gapM;

/** Who else is on the course, in the course view's corner: the rider's group first, then everyone nearby. */
export function NearbyRiders({ together }: { together: RideTogether }) {
  const [open, setOpen] = useState(false);
  const { nearby, ownId, group, asking, ask, leaveGroup, goOffline } = together;
  const inGroup = group.length > 1 && ownId !== null && group.includes(ownId);
  const isMate = ({ id }: RiderRef) => inGroup && group.includes(id);
  const nearest = [...nearby.filter(isMate).sort(byRoad), ...nearby.filter((rider) => !isMate(rider)).slice(0, open ? undefined : Math.max(0, SHOWN - (inGroup ? group.length - 1 : 0))).sort(byRoad)];

  // While the list is open its rows stay put, so a tap lands on the name it aimed at: newcomers go last, and whoever
  // leaves keeps their row. Joining or leaving a group sorts it afresh.
  const groupKey = inGroup ? [...group].sort().join() : '';
  const [held, setHeld] = useState<{ group: string; riders: RiderRef[] } | null>(null);
  if (open) {
    const kept = held?.group === groupKey ? held.riders : [];
    const added = nearest.filter((rider) => !kept.some(({ id }) => id === rider.id));
    if (added.length || held?.group !== groupKey) setHeld({ group: groupKey, riders: [...kept, ...added.map(({ id, name }) => ({ id, name }))] });
  } else if (held) setHeld(null);
  const shown = open && held ? held.riders : nearest;
  const mates = shown.filter(isMate);
  const others = shown.filter((rider) => !isMate(rider));

  const row = ({ id, name }: RiderRef, joinable: boolean) => {
    const rider = nearby.find((entry) => entry.id === id);
    const label = asking?.id === id ? 'Asked' : 'Join';
    return (
      <li key={id} className={`flex items-center gap-2 ${open ? 'min-h-11' : 'min-h-6'}`}>
        <span className={`min-w-0 flex-1 ${open ? 'grid' : 'flex items-baseline gap-2'}`}>
          <span className="min-w-0 flex-1 truncate text-white">{name}</span>
          <span className="flex shrink-0 gap-2 text-[#d8e1ea]">
            {rider && rider.watts !== null && !rider.paused && <span>{rider.watts} W</span>}
            <span>{!rider ? 'gone' : rider.paused ? 'paused' : gapText(rider.gapM)}</span>
          </span>
        </span>
        {open && joinable && (
          <button type="button" className={action} disabled={asking !== null || !rider} onClick={() => ask(id, name)} aria-label={`${label} ${name}`}>{label}</button>
        )}
      </li>
    );
  };

  return (
    <section data-course-top-panel aria-label="Riders nearby" className={`pointer-events-auto max-w-full rounded-lg text-[var(--text)] tabular-nums ${open ? 'w-[16rem] bg-[rgb(11_15_21/0.94)]' : 'w-[13.5rem] bg-[rgb(11_15_21/0.72)] @max-md:w-auto'}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium ${buttonFocusClassName}`}>
        <Users aria-hidden="true" size={15} />{status(together)}
        <ChevronDown aria-hidden="true" size={15} className={`ml-auto ${open ? 'rotate-180' : ''}`} />
      </button>
      <div className={`overflow-y-auto text-xs ${open ? 'max-h-60 @max-md:max-h-36' : 'max-h-60 @max-md:hidden'}`}>
        {inGroup && (
          <div className="border-b border-white/15 px-3 pb-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-[#d8e1ea]">Your group</p>
              {open && <button type="button" className={action} onClick={leaveGroup}>Leave group</button>}
            </div>
            <ul>{mates.map((rider) => row(rider, false))}</ul>
          </div>
        )}
        {others.length > 0 && <ul className="px-3 pb-2">{others.map((rider) => row(rider, true))}</ul>}
      </div>
      {open && (
        <div className="border-t border-white/15 px-3 py-1">
          <button type="button" onClick={goOffline} className={`${action} w-full`}>Go offline for this ride</button>
        </div>
      )}
    </section>
  );
}
