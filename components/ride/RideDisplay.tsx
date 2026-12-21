import { useState } from 'react';
import { secondaryButtonClassName } from '@/components/ui';

const labels = {
  heart: 'Heart rate', cadence: 'Cadence', ftp: '% of FTP',
  clocks: 'Ride time', block: 'Block stats', averages: 'Ride averages',
  advanced: 'Advanced data', profile: 'Profile chart',
};
export type RideDisplayKey = keyof typeof labels;
type Options = Record<RideDisplayKey, boolean>;
const keys = Object.keys(labels) as RideDisplayKey[];
const defaults: Options = {
  heart: true, cadence: true, ftp: true, clocks: true,
  block: false, averages: false, advanced: false, profile: true,
};
const storageKey = 'tempo.ride.display';

function readDisplay(): Options {
  const result = { ...defaults };
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored && localStorage.getItem('tempo.ride.moreData') === '1') {
      return { ...result, block: true, averages: true, advanced: true };
    }
    const saved = JSON.parse(stored ?? '{}');
    for (const key of keys) if (typeof saved?.[key] === 'boolean') result[key] = saved[key];
  } catch { /* Storage is optional during a ride. */ }
  return result;
}

export function useRideDisplay() {
  const [options, setOptions] = useState(readDisplay);
  function change(next: Options) {
    setOptions(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Keep in memory. */ }
  }
  function toggle(key: RideDisplayKey) {
    change({ ...options, [key]: !options[key] });
  }
  function preset(show: boolean, visible: RideDisplayKey[]) {
    const next = { ...options };
    for (const key of visible) next[key] = show;
    change(next);
  }
  return { options, toggle, preset };
}

export function RideDisplay({ settings, visible = keys }: {
  settings: ReturnType<typeof useRideDisplay>;
  visible?: RideDisplayKey[];
}) {
  return (
    <fieldset>
      <legend className="mb-3 text-base font-medium">Show on screen</legend>
      <div className="mb-3 flex gap-2">
        <button type="button" className={secondaryButtonClassName} onClick={() => settings.preset(false, visible)}>Essentials</button>
        <button type="button" className={secondaryButtonClassName} onClick={() => settings.preset(true, visible)}>Show all</button>
      </div>
      <div className="grid grid-cols-2 gap-x-4">
        {visible.map(key => (
          <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 shrink-0 accent-[var(--brand)]" checked={settings.options[key]} onChange={() => settings.toggle(key)} />
            {labels[key]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
