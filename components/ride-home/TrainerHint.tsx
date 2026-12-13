'use client';

import { Laptop } from 'lucide-react';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import { useBluetoothBlocker } from '@/lib/ride/use-bluetooth-blocker';

/** On a browser that can't pair (an iPhone, Safari, Firefox), says where riding with a trainer works. */
export function TrainerHint() {
  const blocker = useBluetoothBlocker();
  const trainer = usePairedTrainer();
  if (!blocker || trainer) return null;
  return (
    <p className="ride-home__hint">
      <Laptop size={15} aria-hidden="true" />
      <span>This browser can’t connect to a trainer. Set up and build workouts here, then ride on a computer in Chrome or Edge.</span>
    </p>
  );
}
