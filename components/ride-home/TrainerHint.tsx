'use client';

import { Laptop } from 'lucide-react';
import { DesktopAppDownload } from '@/components/DesktopAppDownload';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import { useBluetoothBlocker } from '@/lib/ride/use-bluetooth-blocker';

/** When this browser can't pair a trainer, says why and where riding with one works. */
export function TrainerHint({ serverBluetooth }: { serverBluetooth: BluetoothBlocker | null }) {
  const blocker = useBluetoothBlocker(serverBluetooth);
  const trainer = usePairedTrainer();
  if (!blocker || trainer) return null;
  return (
    <div className="workspace-container">
      <div className="ride-home__hint">
        <Laptop size={15} aria-hidden="true" />
        <p>
          <strong>{blocker.reason}</strong>{' '}
          {blocker.otherDevice ? 'Set up and build workouts here, then ride on a computer in Chrome or Edge.' : blocker.fix ?? 'Ride in Chrome or Edge on a computer.'}
        </p>
        <DesktopAppDownload />
      </div>
    </div>
  );
}
