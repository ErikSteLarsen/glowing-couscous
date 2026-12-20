import { useEffect, useId, useRef, useState } from 'react';
import { intensityColor } from '@/lib/intensity-color';
import { pctColor } from '@/lib/workout-profile';
import { applyBias, type RidePlan } from '@/lib/ride/ride-plan';
import { blockLabelLines, intervalSets, setEffortLabel, stepIntensityZone, type RideChartBucket } from '@/lib/ride/ride-chart';

const HEIGHT = 200;
const WIDTH = 1000;
const CORNER_PX = 4;
/** A chart at least this tall has room for its legend and larger block labels. */
const TALL_PX = 160;
const LABEL_PX = 11;
const TALL_LABEL_PX = 13;
/** How far the label over a set may reach past it. */
const SET_OVERHANG_PX = 24;

/** Block outline with softly rounded top corners; rx/ry are in viewBox units so the curve stays circular on screen. */
function blockPath(x0: number, x1: number, yStart: number, yEnd: number, rxUnits: number, ryUnits: number): string {
  const width = x1 - x0;
  const rx = Math.min(rxUnits, width / 2);
  const ry = Math.min(ryUnits, HEIGHT - Math.max(yStart, yEnd));
  if (rx <= 0 || ry <= 0) return `M${x0},${HEIGHT}L${x0},${yStart}L${x1},${yEnd}L${x1},${HEIGHT}Z`;
  const slope = (yEnd - yStart) / width;
  const topLeftY = yStart + slope * rx;
  const topRightY = yEnd - slope * rx;
  return `M${x0},${HEIGHT}L${x0},${yStart + ry}Q${x0},${yStart} ${x0 + rx},${topLeftY}L${x1 - rx},${topRightY}Q${x1},${yEnd} ${x1},${yEnd + ry}L${x1},${HEIGHT}Z`;
}

function clockLabel(totalSec: number): string {
  const minutes = Math.round(totalSec / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}` : `${minutes}m`;
}

/**
 * Workout profile: blocks colored by intensity relative to FTP, the recorded power
 * trace, a heart-rate line on its own scale, and a "now" cursor. Text labels sit in
 * HTML so they do not stretch with the SVG.
 */
export function WorkoutProfileChart({ plan, positionSec, buckets, domainSec, heartRateMaxBpm = null, activeStepIndex = null, biasPct = 0, nameSets = false, className = 'h-40 sm:h-48' }: {
  plan: RidePlan;
  positionSec: number | null;
  buckets: RideChartBucket[];
  domainSec: number;
  heartRateMaxBpm?: number | null;
  activeStepIndex?: number | null;
  /** The rider's intensity change, applied to the efforts written in blocks still to ride. */
  biasPct?: number;
  /** Name short intervals too narrow for their own label: efforts above each set, recoveries at its foot. */
  nameSets?: boolean;
  className?: string;
}) {
  const gradientPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const svgRef = useRef<SVGSVGElement>(null);
  const [pixelSize, setPixelSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const element = svgRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setPixelSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const rxUnits = pixelSize ? (CORNER_PX * WIDTH) / pixelSize.width : 0;
  const ryUnits = pixelSize ? (CORNER_PX * HEIGHT) / pixelSize.height : 0;
  const domain = Math.max(1, domainSec);
  const maxTarget = Math.max(...plan.steps.map((step) => Math.max(step.startWatts ?? 0, step.endWatts ?? 0)), 0);
  const maxPower = Math.max(...buckets.map((bucket) => bucket.power ?? 0), 0);
  const scaleMax = Math.max(maxTarget, maxPower, plan.ftpWatts ?? 0, 100) * (nameSets ? 1.2 : 1.12);
  const y = (watts: number) => HEIGHT - (Math.min(watts, scaleMax) / scaleMax) * HEIGHT;
  const x = (sec: number) => (sec / domain) * WIDTH;
  // Free-ride steps draw at a height from their zone so the shape still reads.
  const zoneWatts = (zone: number) => scaleMax * (0.2 + Math.min(5, Math.max(1, zone)) * 0.1);

  const hrValues = buckets.map((bucket) => bucket.heartRate).filter((value): value is number => value !== null);
  const hrTop = Math.max(heartRateMaxBpm ?? 0, ...hrValues, 180);
  const hrBottom = Math.min(80, ...hrValues);
  const hrY = (bpm: number) => HEIGHT - ((bpm - hrBottom) / Math.max(1, hrTop - hrBottom)) * HEIGHT * 0.92;

  const segments = (pick: (bucket: RideChartBucket) => number | null, toY: (value: number) => number, stepped: boolean) => {
    const paths: string[] = [];
    let current = '';
    let previousEnd = 0;
    for (const bucket of buckets) {
      const value = pick(bucket);
      // Skipped time was never ridden: the line stops there.
      if (current && bucket.x > previousEnd) { paths.push(current); current = ''; }
      previousEnd = bucket.x + bucket.width;
      if (value === null) { if (current) paths.push(current); current = ''; continue; }
      const x0 = x(bucket.x);
      const x1 = x(bucket.x + bucket.width);
      const yy = toY(value).toFixed(1);
      current += stepped ? `${current ? 'L' : 'M'}${x0.toFixed(1)},${yy}L${x1.toFixed(1)},${yy}` : `${current ? 'L' : 'M'}${((x0 + x1) / 2).toFixed(1)},${yy}`;
    }
    if (current) paths.push(current);
    return paths;
  };
  const powerPaths = segments((bucket) => bucket.power, y, true);
  const hrPaths = segments((bucket) => bucket.heartRate, hrY, false);
  const tall = pixelSize !== null && pixelSize.height >= TALL_PX;
  // Whole minutes; a ride shorter than a few minutes has fewer (or no) gridlines rather than repeated ones.
  const ticks = [...new Set([0.25, 0.5, 0.75].map((fraction) => Math.round((domain * fraction) / 60) * 60))].filter((tick) => tick > 0 && tick < domain);
  const blockLabels = pixelSize ? plan.steps.map((step) => {
    const done = positionSec !== null && step.startSec + step.durationSec <= positionSec;
    const lowestWatts = Math.min(step.startWatts ?? zoneWatts(step.zone), step.endWatts ?? zoneWatts(step.zone));
    const widthPx = (step.durationSec / domain) * pixelSize.width;
    const heightPx = (1 - y(lowestWatts) / HEIGHT) * pixelSize.height;
    const linesAt = (size: number) => blockLabelLines(step, { widthPx, heightPx, fontPx: size }, done ? 0 : biasPct);
    let fontPx = tall ? TALL_LABEL_PX : LABEL_PX;
    let lines = linesAt(fontPx);
    if (!lines.length && tall) {
      fontPx = LABEL_PX;
      lines = linesAt(fontPx);
    }
    return { lines, fontPx };
  }) : [];
  const setLabels = nameSets && pixelSize ? intervalSets(plan.steps, (index) => blockLabels[index].lines.length > 0).flatMap(({ durationSec, high, low }) => {
    const widthPx = (durationSec / domain) * pixelSize.width;
    return [
      { sec: high.centerSec, text: setEffortLabel(high, { widthPx: widthPx + SET_OVERHANG_PX, fontPx: LABEL_PX }), bottom: `calc(${100 - (y(high.highWatts) / HEIGHT) * 100}% + 2px)` },
      ...(low ? [{ sec: low.centerSec, text: setEffortLabel(low, { widthPx, fontPx: LABEL_PX }), bottom: '0.25rem' }] : []),
    ];
  }) : [];
  const hasTrace = powerPaths.length > 0 || hrPaths.length > 0;

  return (
    <figure className={`relative w-full ${className}`}>
      <svg ref={svgRef} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={`Workout profile, ${clockLabel(plan.totalSec)}${hasTrace ? ', with recorded power and heart rate' : ''}`} className="absolute inset-0 h-full w-full overflow-visible">
        {ticks.map((tick) => <line key={tick} x1={x(tick)} x2={x(tick)} y1={0} y2={HEIGHT} stroke="var(--border)" vectorEffect="non-scaling-stroke" />)}
        {plan.steps.map((step, index) => {
          const start = step.startWatts ?? zoneWatts(step.zone);
          const end = step.endWatts ?? zoneWatts(step.zone);
          const x0 = x(step.startSec);
          const x1 = x(step.startSec + step.durationSec);
          const done = positionSec !== null && step.startSec + step.durationSec <= positionSec;
          const active = index === activeStepIndex;
          const ramp = plan.ftpWatts && step.kind !== 'pause' && step.startWatts !== null && step.endWatts !== null && start !== end;
          const gradient = `ride-${gradientPrefix}-${index}`;
          const color = step.kind === 'pause' ? 'var(--text-muted)' : intensityColor(stepIntensityZone(step, plan.ftpWatts, done ? 0 : biasPct));
          return (
            <g key={step.id}>
              {ramp && plan.ftpWatts ? (
                <linearGradient id={gradient}>
                  <stop offset="0%" stopColor={pctColor(100 * applyBias(start, done ? 0 : biasPct) / plan.ftpWatts)} />
                  <stop offset="100%" stopColor={pctColor(100 * applyBias(end, done ? 0 : biasPct) / plan.ftpWatts)} />
                </linearGradient>
              ) : null}
              <path
                d={blockPath(x0, x1, y(start), y(end), rxUnits, ryUnits)}
                fill={ramp ? `url(#${gradient})` : color}
                opacity={active ? 0.52 : step.startWatts === null ? 0.2 : done ? 0.18 : 0.27}
                stroke="var(--background)"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
        {plan.ftpWatts ? <line x1={0} x2={WIDTH} y1={y(plan.ftpWatts)} y2={y(plan.ftpWatts)} stroke="var(--text-muted)" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" /> : null}
        {hrPaths.map((d, index) => <path key={`hr${index}`} d={d} fill="none" stroke="var(--text-secondary)" strokeDasharray="6 4" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        {powerPaths.map((d, index) => <path key={`p${index}`} d={d} fill="none" stroke="var(--text)" strokeWidth={1.75} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
        {positionSec !== null ? (
          <>
            <rect x={0} y={0} width={x(positionSec)} height={HEIGHT} fill="var(--background)" opacity={0.18} />
            <line x1={x(positionSec)} x2={x(positionSec)} y1={0} y2={HEIGHT} stroke="var(--brand)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </>
        ) : null}
      </svg>
      {pixelSize ? (
        <div aria-hidden="true" className="data pointer-events-none absolute inset-0 text-center leading-tight text-[var(--text)] [text-shadow:0_0_3px_rgb(0_0_0/80%)]">
          {plan.steps.map((step, index) => {
            const done = positionSec !== null && step.startSec + step.durationSec <= positionSec;
            const { lines, fontPx } = blockLabels[index];
            return lines.length ? (
              <span
                key={step.id}
                className={`absolute bottom-1 -translate-x-1/2 whitespace-nowrap ${done ? 'opacity-60' : index === activeStepIndex ? 'font-semibold' : ''}`}
                style={{ fontSize: fontPx, left: `${((step.startSec + step.durationSec / 2) / domain) * 100}%` }}
              >
                {lines.map((line) => <span key={line} className="block">{line}</span>)}
              </span>
            ) : null;
          })}
          {setLabels.map(({ sec, text, bottom }) => text && (
            <span key={`${sec}-${bottom}`} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ fontSize: LABEL_PX, left: `${(sec / domain) * 100}%`, bottom }}>{text}</span>
          ))}
        </div>
      ) : null}
      {plan.ftpWatts ? (
        <span className="data pointer-events-none absolute right-1 -translate-y-full pb-0.5 text-[11px] text-[var(--text-muted)]" style={{ top: `${(y(plan.ftpWatts) / HEIGHT) * 100}%` }}>FTP {plan.ftpWatts}&nbsp;W</span>
      ) : null}
      <div aria-hidden="true" className="data pointer-events-none absolute inset-x-0 top-full pt-2 text-[11px] leading-none text-[var(--text-muted)]">
        {ticks.map((tick) => <span key={tick} className="absolute -translate-x-1/2" style={{ left: `${(tick / domain) * 100}%` }}>{clockLabel(tick)}</span>)}
        <span className="absolute right-0">{clockLabel(domain)}</span>
      </div>
      {hasTrace && tall ? (
        <figcaption className="pointer-events-none absolute left-1 top-1 flex gap-3 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="h-0.5 w-3 bg-[var(--text)]" />Power</span>
          {hrPaths.length ? <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="w-5 border-t-2 border-dashed border-[var(--text-secondary)]" />Heart rate</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}
