'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import { buttonFocusClassName, secondaryButtonClassName } from '@/components/ui';
import { RideNotice } from '@/components/ride/RideNotice';
import type { RideDeviceManager } from '@/lib/ride/bluetooth';
import { createErgMonitor } from '@/lib/ride/erg-monitor';

export function ErgHint({ manager, watts, onDismiss }: { manager: RideDeviceManager; watts: number; onDismiss: () => void }) {
  const [visible, setVisible] = useState(false);
  const [skipped, setSkipped] = useState(false);

  const dismiss = useEffectEvent(onDismiss);
  useEffect(() => {
    if (skipped) {
      const timer = window.setTimeout(dismiss, 3000);
      return () => window.clearTimeout(timer);
    }
    const check = createErgMonitor(watts, performance.now());
    const timer = window.setInterval(() => setVisible(check(performance.now(), manager.getReading())), 1000);
    return () => window.clearInterval(timer);
  }, [skipped, manager, watts]);

  if (!visible) return null;
  if (skipped) return <RideNotice>Ride conditions changed. No ERG command sent.</RideNotice>;
  return (
    <RideNotice action={(
      <div className="flex shrink-0 items-center gap-3">
        <button type="button" className={secondaryButtonClassName} onClick={() => {
          if (manager.reapplyErg(watts)) onDismiss();
          else setSkipped(true);
        }}>Reapply {watts} W</button>
        <button type="button" className={`min-h-10 text-[var(--text-secondary)] ${buttonFocusClassName}`} onClick={onDismiss}>Dismiss</button>
      </div>
    )}>
      Below ERG target at steady cadence. Try one harder gear.
    </RideNotice>
  );
}
