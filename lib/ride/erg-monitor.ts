import type { RideReading } from './recorder.ts';

type Sample = Pick<RideReading, 'powerWatts' | 'cadenceRpm'>;

// Allow a new resistance setting to settle, then check twelve one-second samples.
// A small absolute floor avoids nudging riders over a few watts during recovery.
const SETTLE_MS = 8000;
const WINDOW = 12;
const MAX_CADENCE_SPREAD = 6;

export function ergShortfall(target: number, { powerWatts, cadenceRpm }: Sample) {
  return cadenceRpm !== null && cadenceRpm >= 40 && powerWatts !== null && powerWatts > 0
    && target - powerWatts >= Math.max(15, target * 0.08);
}

/** One monitor per uninterrupted, acknowledged steady target. No control writes. */
export function createErgMonitor(target: number, startedAt: number) {
  let previous = startedAt;
  let shown = false;
  const samples: { cadence: number; low: boolean }[] = [];
  return (now: number, reading: Sample) => {
    const elapsed = now - previous;
    previous = now;
    const { cadenceRpm, powerWatts } = reading;
    if (elapsed > 2000 || elapsed < 500 || now - startedAt <= SETTLE_MS ||
        cadenceRpm === null || cadenceRpm < 40 || powerWatts === null || powerWatts <= 0) {
      shown = false;
      samples.length = 0;
      return false;
    }
    const low = ergShortfall(target, reading);
    samples.push({ cadence: cadenceRpm, low });
    if (samples.length > WINDOW) samples.shift();
    if (samples.length < WINDOW) return false;
    const rpm = samples.map(sample => sample.cadence);
    // Ignore one or two better readings so the action doesn't jump under a rider's finger.
    if (Math.max(...rpm) - Math.min(...rpm) > MAX_CADENCE_SPREAD || samples.slice(-3).every(sample => !sample.low)) {
      shown = false;
      samples.length = 0;
    } else if (low && samples.filter(sample => sample.low).length >= WINDOW - 2) {
      shown = true;
    }
    return shown;
  };
}
