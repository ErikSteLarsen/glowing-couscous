import { wattColor } from '@/lib/power-zone';
import { formatDuration } from '@/lib/format-duration';
import type { ActivityTrace, RideReviewBand } from '@/lib/activity-review';

const WIDTH = 320;
const HEIGHT = 40;

/** Free ride stands apart; consecutive workouts alternate so their edges show. */
function bandOpacity(band: RideReviewBand, index: number) {
  if (band.sessionId === null) return 0.25;
  return index % 2 === 0 ? 0.12 : 0.22;
}

/** A compact trace for the entire recording, with the ride's workout and free-ride spans. */
export function ActivityCardTrace({ trace, bands, ftpWatts, label, recordedZone }: {
  trace: ActivityTrace;
  bands: RideReviewBand[];
  ftpWatts: number | null;
  label: string;
  recordedZone?: number | null;
}) {
  const values = trace.power ?? trace.heartRate;
  if (!values) return null;
  const present = values.filter((value): value is number => value !== null);
  if (!present.length) return null;
  const top = Math.max(...present, 1) * 1.05;
  const bottom = trace.power ? 0 : Math.min(...present) * 0.9;
  const x = (seconds: number) => seconds / trace.durationSec * WIDTH;
  const y = (value: number) => HEIGHT - ((value - bottom) / (top - bottom || 1)) * HEIGHT;
  const lines: string[] = [];
  let line = '';
  values.forEach((value, index) => {
    if (value === null) {
      if (line) lines.push(line);
      line = '';
    } else {
      const point = `${x(Math.min(trace.durationSec, (index + 0.5) * trace.bucketSec)).toFixed(1)},${y(value).toFixed(1)}`;
      line += line ? ` L${point}` : `M${point}`;
    }
  });
  if (line) lines.push(line);
  const description = `${label}, ${trace.power ? 'power' : 'heart rate'} over ${formatDuration(trace.durationSec)}`;

  return (
    <svg role="img" aria-label={description} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" className="block h-10 w-full border-b border-[var(--border)]">
      {bands.map((band, index) => (
        <rect key={band.startSec} x={x(band.startSec)} width={x(band.endSec - band.startSec)} height={HEIGHT}
          fill={band.sessionId === null ? 'var(--border-strong)' : 'var(--brand)'}
          opacity={bandOpacity(band, index)}
          stroke="var(--surface)" strokeWidth="1" vectorEffect="non-scaling-stroke">
          <title>{band.title}</title>
        </rect>
      ))}
      {trace.power && ftpWatts ? values.map((value, index) => value === null ? null : (
        <rect key={index} x={x(index * trace.bucketSec)} y={y(value)} width={x(Math.min(trace.bucketSec, trace.durationSec - index * trace.bucketSec))} height={HEIGHT - y(value)}
          fill={wattColor(value, ftpWatts)} fillOpacity="0.42" shapeRendering="crispEdges" />
      )) : null}
      {lines.map((path) => (
        <path key={path} d={path} fill="none" stroke={recordedZone == null || (trace.power && ftpWatts) ? 'var(--text-secondary)' : `var(--color-zone-${recordedZone})`} strokeWidth="1" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
