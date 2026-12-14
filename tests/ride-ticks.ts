import { tick, type RideReading, type RideRecording } from '../lib/ride/recorder.ts';
import type { RidePlan } from '../lib/ride/ride-plan.ts';

/** Ticks once a second up to `toMs`, as the ride page does, so a long stretch is ride time rather than a sleep gap. */
export function rideTo(recording: RideRecording, plan: RidePlan, toMs: number, latest?: RideReading): RideRecording {
  let next = recording;
  for (let ms = (next.lastTickAtMs ?? toMs) + 1000; ms < toMs; ms += 1000) next = tick(next, plan, ms);
  return tick(next, plan, toMs, latest);
}
