import { wattZone } from '../power-zone.ts';
import { ZONE_BANDS } from '../workout-zone-intensity.ts';
import { complianceTolerance, complianceTone } from './ride-chart.ts';

/** Where the marker sits on the lane, 0 to 1, and what the lane shows behind it. */
export type PowerLane =
  | { kind: 'target'; tone: 'on' | 'over' | 'under'; deltaWatts: number; at: number; from: number; to: number }
  | { kind: 'zone'; zone: number; at: number }
  | { kind: 'empty' };

const EDGE = 0.02;
const onLane = (share: number) => Math.min(1 - EDGE, Math.max(EDGE, share));

/** Judge power against a watt target; without one, place it among the power zones. */
export function powerLane(watts: number | null, targetWatts: number | null, ftpWatts: number | null): PowerLane {
  if (watts === null) return { kind: 'empty' };
  const tone = complianceTone(watts, targetWatts);
  if (tone !== 'none' && targetWatts !== null) {
    // A quarter of the target to each side, and always well past the edge of the target window.
    const tolerance = complianceTolerance(targetWatts), reach = Math.max(targetWatts * 0.25, tolerance * 2.5);
    const share = (delta: number) => 0.5 + delta / reach / 2;
    return { kind: 'target', tone, deltaWatts: watts - targetWatts, at: onLane(share(watts - targetWatts)), from: share(-tolerance), to: share(tolerance) };
  }
  const zone = wattZone(watts, ftpWatts);
  if (!zone || !ftpWatts) return { kind: 'empty' };
  const bands = ZONE_BANDS.power;
  // The top zone has no end; let half again as much fill it.
  const edges = [0, bands[2].low, bands[3].low, bands[4].low, bands[5].low, bands[5].low * 1.5];
  const within = Math.min(1, ((100 * watts) / ftpWatts - edges[zone - 1]) / (edges[zone] - edges[zone - 1]));
  return { kind: 'zone', zone, at: onLane((zone - 1 + within) / 5) };
}
