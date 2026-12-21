'use client';

import { useEffect, useState } from 'react';
import type { RideReading } from '@/lib/ride/recorder';

/** Long enough to ignore the last turns after pressing Pause. */
const PEDALLING_MS = 1500;
const MIN_WATTS = 20;
const MIN_CADENCE_RPM = 20;

/** True once the rider has kept pedalling a paused ride, which records nothing until Resume. */
export function usePedallingWhilePaused(paused: boolean, reading: RideReading): boolean {
  const pedalling = paused && ((reading.powerWatts ?? 0) >= MIN_WATTS || (reading.cadenceRpm ?? 0) >= MIN_CADENCE_RPM);
  const [sustained, setSustained] = useState(false);

  useEffect(() => {
    if (!pedalling) return;
    const timer = window.setTimeout(() => setSustained(true), PEDALLING_MS);
    return () => {
      window.clearTimeout(timer);
      setSustained(false);
    };
  }, [pedalling]);

  return pedalling && sustained;
}
