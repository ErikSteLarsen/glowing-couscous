import { getTempoZoneMeta } from './tempo-blocks.ts';
import { zoneForPct } from './workout-catalog/metrics.ts';

/** Use the displayed watts, never a rounded percentage or a substitute FTP. */
export function wattZone(watts: number | null | undefined, ftp: number | null | undefined) {
  if (watts == null || !Number.isFinite(watts) || watts < 0 || !ftp || !Number.isFinite(ftp) || ftp < 0) return null;
  return zoneForPct(100 * watts / ftp);
}

/** Match recorded chart samples to the whole watts in their readouts. */
export function wattColor(watts: number, ftp: number | null) {
  const zone = wattZone(Math.round(watts), ftp);
  return zone ? getTempoZoneMeta(zone).solid : 'var(--text-muted)';
}
