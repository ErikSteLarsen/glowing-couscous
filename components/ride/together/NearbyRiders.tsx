'use client';

import { useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import { gapText } from '@/lib/ride-together/display';
import type { RideTogether } from './use-ride-together';

const SHOWN = 4;

function status({ state, riding, nearby }: RideTogether) {
  if (state === 'replaced') return 'Riding on another device';
  if (state === 'stopped') return 'Riding privately';
  if (state !== 'online') return 'Connecting…';
  if (!nearby.length) return 'Nobody else here yet';
  return `${riding} riding here`;
}

/** Who else is on the course, in the course view's corner. Opens to everyone nearby and the choices. */
export function NearbyRiders({ together }: { together: RideTogether }) {
  const [open, setOpen] = useState(false);
  const { nearby, mode, setMode, ridePrivately } = together;
  const listed = [...(open ? nearby : nearby.slice(0, SHOWN))].sort((a, b) => b.gapM - a.gapM);
  return (
    <section aria-label="Riders nearby" className={`pointer-events-auto w-[13.5rem] rounded-lg text-[var(--text)] tabular-nums ${open ? 'bg-[rgb(11_15_21/0.94)]' : 'bg-[rgb(11_15_21/0.72)] @max-md:w-auto'}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium ${buttonFocusClassName}`}>
        <Users aria-hidden="true" size={15} />{status(together)}
        <ChevronDown aria-hidden="true" size={15} className={`ml-auto ${open ? 'rotate-180' : ''}`} />
      </button>
      {listed.length > 0 && (
        <ul className={`max-h-60 overflow-y-auto px-3 pb-2 text-xs ${open ? '@max-md:max-h-24' : '@max-md:hidden'}`}>
          {listed.map(({ id, name, gapM, watts, paused }) => (
            <li key={id} className="flex min-h-6 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-white">{name}</span>
              {watts !== null && !paused && <span className="text-[#d8e1ea]">{watts} W</span>}
              <span className="shrink-0 text-[#d8e1ea]">{paused ? 'paused' : gapText(gapM)}</span>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <div className="border-t border-white/15 px-3 py-2">
          <div role="group" aria-label="Show riders" className="grid grid-cols-2 gap-1">
            {([['true', 'Real gaps'], ['together', 'Keep together']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}
                className={`min-h-11 rounded-md px-1 text-xs font-medium ${mode === id ? 'bg-white/20 text-white' : 'text-[#d8e1ea] control-hover:bg-white/10'} ${buttonFocusClassName}`}>{label}</button>
            ))}
          </div>
          <p className="mt-1 text-[11px] @max-md:hidden leading-4 text-[#d8e1ea]">{mode === 'together' ? 'Everyone is drawn close by. The list shows the real gaps.' : 'Riders are drawn where they really are.'}</p>
          <button type="button" onClick={ridePrivately} className={`mt-1 min-h-11 w-full rounded-md text-xs font-medium text-white control-hover:bg-white/10 ${buttonFocusClassName}`}>Ride privately</button>
        </div>
      )}
    </section>
  );
}
