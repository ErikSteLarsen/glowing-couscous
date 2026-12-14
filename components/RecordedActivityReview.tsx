'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { PowerValue } from '@/components/PowerValue';
import { RideWorkoutStatus } from '@/components/RideParts';
import { dangerTextClassName, secondaryButtonClassName, sectionHeadingClassName, Surface } from '@/components/ui';
import type { ActivitySeriesPoint } from '@/lib/activity-series';
import {
  axisTicks,
  buildReviewSeries,
  buildRideReview,
  describeRideTime,
  summarizeRecording,
  type RecordingSummary,
  type ReviewMetric,
  type RideOverview,
  type RideWorkoutReview,
  type ReviewSeries,
} from '@/lib/activity-review';
import type { RideExecution } from '@/lib/ride/ride-execution';
import { formatClock, formatDuration, formatDurationExact } from '@/lib/format-duration';
import { wattColor, wattZone } from '@/lib/power-zone';
import { pctColor } from '@/lib/workout-profile';

type Telemetry = { distanceMeters: number | null; elevationGainMeters: number | null; points: ActivitySeriesPoint[] };

/** Left gutter for the vertical axis labels; every chart shares it so one cursor lines up across them. */
const GUTTER_PX = 44;

/**
 * What a recorded activity shows first: the recorded totals, one time axis of every
 * recorded measurement, and measurements for each ridden block. The side column (note, the workout) comes from the page.
 */
export function RecordedActivityReview({
  activityId,
  durationSec,
  ftpWatts,
  execution,
  overview,
  focusId,
  tss,
  side,
}: {
  activityId: number;
  durationSec: number;
  ftpWatts: number | null;
  execution: RideExecution | null;
  overview: RideOverview | null;
  focusId: number | null;
  /** "73 TSS" or "No TSS", as saved with the activity. */
  tss: string;
  /** The page's side column (note, the workout); without one the review takes the full width. */
  side?: ReactNode;
}) {
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setError('Loading the recorded data took too long.');
    }, 30_000);
    fetch(`/api/activity-imports/${activityId}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json().catch(() => ({})) as { error?: string; telemetry?: Telemetry };
        if (!response.ok || !Array.isArray(result.telemetry?.points)) throw new Error(result.error || 'Could not load the recorded data.');
        return result.telemetry;
      })
      .then((result) => { if (!controller.signal.aborted) setTelemetry(result); })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'Could not load the recorded data.');
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [activityId, attempt]);

  const derived = useMemo(() => {
    if (!telemetry) return null;
    return {
      series: buildReviewSeries(telemetry.points, durationSec),
      summary: summarizeRecording(telemetry.points, durationSec),
      ride: execution ? buildRideReview(execution, telemetry.points, durationSec, focusId) : null,
    };
  }, [telemetry, durationSec, execution, focusId]);

  const rideWorkouts = new Map(overview?.workouts.map((workout) => [workout.sessionId, workout]));
  const timeDetail = overview ? describeRideTime(overview) : null;

  return (
    <div className="space-y-6">
      <RecordedStats
        durationSec={durationSec}
        timeDetail={timeDetail}
        distanceMeters={telemetry?.distanceMeters ?? null}
        elevationGainMeters={telemetry?.elevationGainMeters ?? null}
        summary={derived?.summary ?? null}
        tss={tss}
        ftpWatts={ftpWatts}
        loading={!telemetry && !error}
      />
      <div className="@container">
        <div className={`flex flex-col gap-6 ${side ? '@4xl:grid @4xl:grid-cols-[minmax(0,1fr)_320px] @4xl:items-start' : ''}`}>
          <div className="min-w-0 space-y-6">
            <Surface aria-labelledby="recorded-timeline-heading" className="min-w-0 space-y-3">
              <div>
                <h2 ref={heading} tabIndex={-1} id="recorded-timeline-heading" className={sectionHeadingClassName}>What you rode</h2>
                <p className="mt-1 text-[13px] text-[var(--text-secondary)]">Tap, drag, hover or use the arrow keys to read all values at the same time.</p>
              </div>
              {error ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p role="alert" className={dangerTextClassName}>{error}</p>
                  <button type="button" className={secondaryButtonClassName} onClick={() => {
                    heading.current?.focus({ preventScroll: true });
                    setError('');
                    setAttempt((value) => value + 1);
                  }}>Try again</button>
                </div>
              ) : null}
              {!derived && !error ? <TimelineSkeleton /> : null}
              {derived ? <Timeline series={derived.series} ride={derived.ride} focusId={focusId} ftpWatts={ftpWatts} /> : null}
            </Surface>
            {derived?.ride?.groups.length ? (
              <Surface aria-labelledby="step-results-heading" className="min-w-0 space-y-4">
                <h2 id="step-results-heading" className={sectionHeadingClassName}>Block by block</h2>
                {derived.ride.groups.map((group) => (
                  <StepTable key={group.startSec} group={group} ftpWatts={ftpWatts} workout={group.sessionId === null ? undefined : rideWorkouts.get(group.sessionId)} hasPower={Boolean(derived.series.metrics.power)} />
                ))}
              </Surface>
            ) : null}
          </div>
          {side ? <div className="min-w-0 space-y-4">{side}</div> : null}
        </div>
      </div>
    </div>
  );
}

type RideReview = ReturnType<typeof buildRideReview>;

function RecordedStats({ durationSec, timeDetail, distanceMeters, elevationGainMeters, summary, tss, ftpWatts, loading }: {
  durationSec: number;
  timeDetail: string | null;
  distanceMeters: number | null;
  elevationGainMeters: number | null;
  summary: RecordingSummary | null;
  tss: string;
  ftpWatts: number | null;
  loading: boolean;
}) {
  const stats: Array<{ label: string; value: ReactNode; unit?: string; detail?: ReactNode }> = [
    {
      label: 'Time',
      value: formatDuration(durationSec),
      detail: timeDetail,
    },
  ];
  if (distanceMeters !== null) {
    const speed = summary?.averageSpeedMetersPerSecond ?? null;
    stats.push({
      label: 'Distance',
      value: (distanceMeters / 1000).toFixed(distanceMeters >= 100_000 ? 0 : 1),
      unit: 'km',
      detail: speed === null ? null : `${(speed * 3.6).toFixed(1)} km/h avg`,
    });
  }
  if (summary?.averagePowerWatts != null) {
    stats.push({
      label: 'Avg power',
      value: <PowerValue watts={summary.averagePowerWatts} ftp={ftpWatts} />,
      unit: 'W',
      detail: summary.normalizedPowerWatts === null ? null : <>NP <PowerValue watts={summary.normalizedPowerWatts} ftp={ftpWatts} />&nbsp;W</>,
    });
  }
  const [tssValue, tssUnit] = tss.endsWith('TSS') && tss !== 'No TSS' ? [tss.replace(/\s*TSS$/, ''), 'TSS'] : [tss, undefined];
  const normalized = summary?.normalizedPowerWatts ?? null;
  stats.push({ label: 'Training load', value: tssValue, unit: tssUnit, detail: normalized !== null && ftpWatts ? `IF ${(normalized / ftpWatts).toFixed(2)}` : null });
  if (summary?.averageHeartRateBpm != null) {
    stats.push({
      label: 'Heart rate',
      value: String(Math.round(summary.averageHeartRateBpm)),
      unit: 'bpm',
      detail: summary.maxHeartRateBpm === null ? null : `max ${Math.round(summary.maxHeartRateBpm)}`,
    });
  }
  if (summary?.averageCadenceRpm != null) {
    stats.push({
      label: 'Cadence',
      value: String(Math.round(summary.averageCadenceRpm)),
      unit: 'rpm',
      detail: elevationGainMeters === null ? null : `${Math.round(elevationGainMeters)} m climbed`,
    });
  } else if (elevationGainMeters !== null) {
    stats.push({ label: 'Elevation gain', value: String(Math.round(elevationGainMeters)), unit: 'm' });
  }

  return (
    <dl aria-busy={loading || undefined} className="grid grid-cols-2 border-y border-[var(--border)] sm:grid-cols-3 lg:grid-cols-6">
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 border-[var(--border)] px-3 py-3 max-sm:odd:pl-0 max-sm:even:border-l max-sm:[&:nth-child(n+3)]:border-t sm:max-lg:border-l sm:max-lg:[&:nth-child(3n+1)]:border-l-0 sm:max-lg:[&:nth-child(3n+1)]:pl-0 lg:border-l lg:px-4 lg:[&:nth-child(6n+1)]:border-l-0 lg:[&:nth-child(6n+1)]:pl-0">
          <dt className="text-[12px] font-medium text-[var(--text-secondary)]">{stat.label}</dt>
          <dd className="metric-text mt-1 text-[22px] font-medium leading-tight tracking-[-0.02em] text-[var(--text)] sm:text-[24px]">
            {stat.value}
            {stat.unit ? <span className="ml-1 text-[13px] font-medium tracking-normal text-[var(--text-muted)]">{stat.unit}</span> : null}
          </dd>
          {stat.detail ? <dd className="metric-text mt-0.5 text-[12px] text-[var(--text-muted)]">{stat.detail}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------- timeline

type ChartDefinition = {
  metric: ReviewMetric;
  label: string;
  format: (value: number) => string;
  /** Axis label without the unit, so the gutter stays narrow. */
  tick: (value: number) => string;
  unit: string;
  fill?: boolean;
};

const CHARTS: ChartDefinition[] = [
  { metric: 'power', label: 'Power', unit: 'W', format: (value) => `${Math.round(value)} W`, tick: (value) => String(Math.round(value)) },
  { metric: 'heartRate', label: 'Heart rate', unit: 'bpm', format: (value) => `${Math.round(value)} bpm`, tick: (value) => String(Math.round(value)) },
  { metric: 'cadence', label: 'Cadence', unit: 'rpm', format: (value) => `${Math.round(value)} rpm`, tick: (value) => String(Math.round(value)) },
  { metric: 'speed', label: 'Speed', unit: 'km/h', format: (value) => `${(value * 3.6).toFixed(1)} km/h`, tick: (value) => String(Math.round(value * 3.6)) },
  { metric: 'elevation', label: 'Elevation', unit: 'm', fill: true, format: (value) => `${Math.round(value)} m`, tick: (value) => String(Math.round(value)) },
];

function formatTick(seconds: number) {
  if (seconds === 0) return '0';
  if (seconds % 60) return formatClock(seconds);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.round((seconds % 3600) / 60);
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}` : `${minutes}m`;
}

function timeTicks(spanSec: number) {
  const step = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200].find((candidate) => spanSec / candidate <= 7) ?? 7200;
  const ticks: number[] = [];
  for (let value = 0; value <= spanSec; value += step) ticks.push(value);
  return ticks;
}

type Scale = { min: number; max: number; ticks: number[] };

function scaleFor(values: Array<number | null>, chart: ChartDefinition, floor?: number): Scale {
  const present = values.filter((value): value is number => value !== null);
  if (!present.length) return { min: 0, max: 1, ticks: [] };
  const sorted = [...present].sort((a, b) => a - b);
  const low = sorted[0];
  const high = sorted.at(-1)!;
  const pad = Math.max((high - low) * 0.08, chart.metric === 'speed' ? 0.5 : 1);
  const min = floor ?? Math.max(0, low - pad);
  const max = high + pad;
  // Ask for more than shown: a narrow strip still gets two or three labelled values.
  const inside = (count: number) => axisTicks(min, max, count).filter((tick) => tick >= min && tick <= max);
  const ticks = inside(4).length >= 2 ? inside(4) : inside(7);
  return { min, max, ticks };
}

/** "Tempo Trio / Tempo" or "Free ride": the part of the ride, and the block within it, at `seconds`. */
function partAt(ride: RideReview | null, seconds: number) {
  const band = ride?.bands.find((candidate) => seconds >= candidate.startSec && seconds < candidate.endSec) ?? ride?.bands.at(-1);
  if (!ride || !band) return null;
  const group = ride.groups.find((candidate) => candidate.startSec === band.startSec);
  let start = band.startSec;
  for (const row of group?.rows ?? []) {
    if (seconds < start + row.riddenSec) return row.kind === 'step' ? `${band.title} / ${row.title}` : band.title;
    start += row.riddenSec;
  }
  return band.title;
}

/** Labels at the edges stay inside the chart: the first starts at its tick, the last ends at it. */
function tickLabelTransform(tick: number, fraction: number) {
  if (tick === 0) return 'none';
  return fraction > 0.97 ? 'translateX(-100%)' : 'translateX(-50%)';
}

/** Rough width of a segment label at 11px, with its padding. */
const bandLabelFits = (title: string, widthPx: number) => widthPx >= title.length * 6.2 + 8;

function Timeline({ series, ride, focusId, ftpWatts }: {
  series: ReviewSeries;
  ride: RideReview | null;
  focusId: number | null;
  ftpWatts: number | null;
}) {
  const plotRef = useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const [cursor, setCursor] = useState<number | null>(null);
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return;
    const observer = new ResizeObserver(([entry]) => setPlotWidth(entry.contentRect.width));
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);
  const [announce, setAnnounce] = useState('');
  const descriptionId = useId();
  const columns = Math.ceil(series.durationSec / series.bucketSec);
  const spanSec = series.durationSec;
  const hasFreeRide = ride?.bands.some((band) => band.sessionId === null);
  const charts = CHARTS.filter((chart) => series.metrics[chart.metric]);

  if (!charts.length && !ride?.bands.length) {
    return <p className="text-[13px] text-[var(--text-secondary)]">This activity has no recorded data to chart.</p>;
  }

  const xFraction = (seconds: number) => seconds / spanSec;
  const cursorSec = cursor === null ? null : cursor * series.bucketSec;
  const cursorLeft = cursorSec === null ? null : `calc(${GUTTER_PX}px + (100% - ${GUTTER_PX}px) * ${xFraction(Math.min(spanSec, cursorSec + series.bucketSec / 2))})`;

  function readout(index: number) {
    const seconds = Math.min(series.durationSec, index * series.bucketSec);
    const time = [formatClock(seconds), partAt(ride, seconds)].filter(Boolean).join(' / ');
    const parts = charts.flatMap((chart) => {
      const value = series.metrics[chart.metric]?.[index];
      if (value == null) return [];
      const zone = chart.metric === 'power' ? wattZone(Math.round(value), ftpWatts) : null;
      return [`${chart.label} ${chart.format(value)}${zone ? `, zone ${zone}` : ''}`];
    });
    return `${time}: ${parts.join(', ') || 'no data'}`;
  }

  function moveTo(clientX: number) {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= GUTTER_PX) return;
    const fraction = (clientX - rect.left - GUTTER_PX) / (rect.width - GUTTER_PX);
    const seconds = fraction * spanSec;
    if (seconds < 0 || seconds > series.durationSec) { setCursor(null); return; }
    setCursor(Math.min(columns - 1, Math.max(0, Math.floor(seconds / series.bucketSec))));
  }

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    moveTo(event.clientX);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? Math.max(1, Math.round(60 / series.bucketSec)) : 1;
    let next: number | null = cursor;
    if (event.key === 'ArrowRight') next = cursor === null ? 0 : Math.min(columns - 1, cursor + step);
    else if (event.key === 'ArrowLeft') next = cursor === null ? columns - 1 : Math.max(0, cursor - step);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = columns - 1;
    else if (event.key === 'Escape') { setCursor(null); setAnnounce(''); return; }
    else return;
    event.preventDefault();
    setCursor(next);
    if (next !== null) setAnnounce(readout(next));
  }

  return (
    <div>
      {hasFreeRide ? (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--text-secondary)]" aria-hidden="true">
          {series.metrics.power ? <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm" style={{ background: ftpWatts ? pctColor(80) : 'var(--brand)' }} />Your power</span> : null}
          {hasFreeRide ? <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm border border-dashed border-[var(--border-strong)]" />Free ride</span> : null}
        </div>
      ) : null}
      <div
        ref={plotRef}
        role="group"
        tabIndex={0}
        aria-label="Recorded data over time"
        aria-describedby={descriptionId}
        onKeyDown={onKeyDown}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') setCursor(null); }}
        onBlur={() => { setCursor(null); setAnnounce(''); }}
        className="relative touch-pan-y select-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--surface)]"
      >
        <p id={descriptionId} className="sr-only">Use the left and right arrow keys to move one reading at a time. Hold Shift to move about a minute. Home and End jump to the first and last readings. Escape clears the readout.</p>
        <p className="sr-only" aria-live="polite">{announce}</p>

        {ride?.bands.length ? (
          <div role="list" aria-label="Ride segments" className="flex h-5 items-stretch pb-0.5" style={{ marginLeft: GUTTER_PX }}>
            {ride.bands.map((band) => {
              const fraction = (band.endSec - band.startSec) / spanSec;
              const name = `${band.title}, ${formatClock(band.startSec)}–${formatClock(band.endSec)}`;
              // Too narrow for its name: the tooltip and screen readers still have it, and nothing is cut off.
              const fits = plotWidth > 0 && bandLabelFits(band.title, fraction * (plotWidth - GUTTER_PX));
              return (
                <span
                  key={band.startSec}
                  role="listitem"
                  className={`min-w-0 overflow-hidden whitespace-nowrap border-r border-[var(--surface)] px-1 text-[11px] ${band.sessionId !== null && band.sessionId === focusId ? 'bg-[var(--brand)] text-[var(--background)]' : band.sessionId === null ? 'bg-[var(--border)] text-[var(--text-muted)]' : 'bg-[var(--raised)] text-[var(--text)]'}`}
                  style={{ width: `${fraction * 100}%`, paddingInline: fits ? undefined : 0 }}
                  title={name}
                >{fits ? band.title : <span className="sr-only">{name}</span>}</span>
              );
            })}
          </div>
        ) : null}

        {charts.map((chart, index) => (
          <MetricChart
            key={chart.metric}
            chart={chart}
            values={series.metrics[chart.metric]!}
            series={series}
            spanSec={spanSec}
            primary={index === 0}
            bands={ride?.bands}
            focusId={focusId}
            ftpWatts={chart.metric === 'power' ? ftpWatts : null}
            cursor={cursor}
            cursorLeft={cursorLeft}
          />
        ))}

        <div className="relative mt-1 h-4 text-[11px] text-[var(--text-muted)]" style={{ marginLeft: GUTTER_PX }} aria-hidden="true">
          {timeTicks(spanSec).map((tick) => (
            <span key={tick} className="metric-text absolute top-0 whitespace-nowrap" style={{ left: `${xFraction(tick) * 100}%`, transform: tickLabelTransform(tick, xFraction(tick)) }}>
              {formatTick(tick)}
            </span>
          ))}
        </div>

        {cursorLeft !== null && cursorSec !== null ? (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute bottom-5 top-0 w-px bg-[var(--text)] opacity-70" style={{ left: cursorLeft }} />
            <div
              aria-hidden="true"
              className="metric-text pointer-events-none absolute -translate-y-full truncate rounded-md bg-[var(--text)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--background)]"
              style={{ left: cursorLeft, top: ride?.bands.length ? 20 : 0, maxWidth: `calc((100% - ${GUTTER_PX}px) / 2)`, transform: cursorSec + series.bucketSec / 2 > spanSec / 2 ? 'translateX(-100%)' : undefined }}
            >
              {[formatClock(cursorSec), partAt(ride, cursorSec)].filter(Boolean).join(', ')}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** The focused workout stands out, free riding stays visible, other workouts recede. */
function bandFillOpacity(sessionId: number | null, focusId: number | null) {
  if (sessionId !== null && sessionId === focusId) return 0.18;
  return sessionId === null ? 0.16 : 0.05;
}

type MetricPlotProps = {
  chart: ChartDefinition;
  values: Array<number | null>;
  series: ReviewSeries;
  spanSec: number;
  primary: boolean;
  bands?: RideReview['bands'];
  focusId: number | null;
  ftpWatts: number | null;
};

function buildMetricPlot({ chart, values, series, spanSec, primary, bands, focusId, ftpWatts }: MetricPlotProps) {
  const width = 1000;
  const height = primary ? 200 : 64;
  const powerReference = chart.metric === 'power'
    ? Math.max(...values.filter((value): value is number => value !== null), ftpWatts ? ftpWatts * 1.05 : 1) * 1.06
    : 0;
  const scale: Scale = chart.metric === 'power'
    ? { min: 0, max: powerReference, ticks: axisTicks(0, powerReference, 5).filter((tick) => tick <= powerReference) }
    : scaleFor(values, chart);

  const x = (seconds: number) => (seconds / spanSec) * width;
  const y = (value: number) => {
    const fraction = (value - scale.min) / (scale.max - scale.min || 1);
    const bounded = Math.min(1, Math.max(0, fraction));
    return height - bounded * height;
  };
  const columnWidth = x(series.bucketSec);
  const zoned = chart.metric === 'power' && Boolean(ftpWatts);

  // One path per recorded stretch; a gap longer than a reading's hold breaks the line.
  const lines: string[] = [];
  let current = '';
  values.forEach((value, index) => {
    if (value === null) { if (current) lines.push(current); current = ''; return; }
    const point = `${x((index + 0.5) * series.bucketSec).toFixed(1)},${y(value).toFixed(1)}`;
    current += current ? ` L${point}` : `M${point}`;
  });
  if (current) lines.push(current);

  const average = (() => {
    const present = values.filter((entry): entry is number => entry !== null);
    return present.length ? present.reduce((sum, entry) => sum + entry, 0) / present.length : null;
  })();
  const range = (() => {
    const present = values.filter((entry): entry is number => entry !== null);
    return present.length ? { low: Math.min(...present), high: Math.max(...present) } : null;
  })();

  const label = primary && chart.metric === 'power' ? null : (
    <div className="flex items-baseline justify-between text-[12px]" style={{ marginLeft: GUTTER_PX }}>
      <span className="font-medium text-[var(--text)]">{chart.label}</span>
      {chart.metric === 'elevation' && range ? <span className="metric-text text-[var(--text-secondary)]">{chart.tick(range.low)}–{chart.format(range.high)}</span>
        : average !== null ? <span className="metric-text text-[var(--text-secondary)]">{chart.format(average)} avg</span> : null}
    </div>
  );
  const plot = (
    <>
      {/* Vertical axis: a few round values so a reading has a scale. */}
      <div aria-hidden="true" className="absolute inset-y-0 left-0 text-[11px] text-[var(--text-muted)]" style={{ width: GUTTER_PX - 8 }}>
        {scale.ticks.map((tick) => (
          <span key={tick} className="metric-text absolute right-0 -translate-y-1/2 leading-none" style={{ top: `${(y(tick) / height) * 100}%` }}>
            {chart.tick(tick)}
          </span>
        ))}
      </div>
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="chart-reveal absolute inset-y-0 right-0 block h-full overflow-visible"
        style={{ left: GUTTER_PX, width: `calc(100% - ${GUTTER_PX}px)` }}
      >
        {scale.ticks.map((tick) => (
          <line key={tick} x1="0" x2={width} y1={y(tick)} y2={y(tick)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
        ))}
        {bands?.map((band) => (
          <rect key={band.startSec} x={x(band.startSec)} y="0" width={x(band.endSec) - x(band.startSec)} height={height}
            fill={band.sessionId !== null && band.sessionId === focusId ? 'var(--brand)' : 'var(--border-strong)'}
            fillOpacity={bandFillOpacity(band.sessionId, focusId)}
            stroke="var(--surface)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        ))}
        {zoned && ftpWatts ? (
          <g opacity="0.42">
            {values.map((entry, index) => entry === null ? null : (
              <rect
                key={index}
                x={x(index * series.bucketSec)}
                y={y(entry)}
                width={columnWidth + 0.6}
                height={height - y(entry)}
                fill={wattColor(entry, ftpWatts)}
                shapeRendering="crispEdges"
              />
            ))}
          </g>
        ) : null}
        {chart.fill || (chart.metric === 'power' && !zoned) ? lines.map((line, index) => (
          <path key={`fill-${index}`} d={`${line} V${height} H${line.slice(1).split(',')[0]} Z`} fill={chart.metric === 'power' ? 'var(--brand)' : 'var(--text-muted)'} fillOpacity="0.16" />
        )) : null}
        {lines.map((line, index) => (
          <path
            key={index}
            d={line}
            fill="none"
            stroke={zoned ? 'color-mix(in srgb, var(--text) 55%, transparent)' : chart.metric === 'power' ? 'var(--brand)' : 'var(--text-secondary)'}
            strokeWidth={zoned ? 1 : 1.5}
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
          />
        ))}
        {chart.metric === 'power' && ftpWatts && ftpWatts < scale.max ? (
          <line x1="0" x2={width} y1={y(ftpWatts)} y2={y(ftpWatts)} stroke="var(--text-muted)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        ) : null}
      </svg>
      {chart.metric === 'power' && ftpWatts && ftpWatts < scale.max ? (
        <span aria-hidden="true" className="metric-text pointer-events-none absolute right-0 -translate-y-full rounded-sm bg-[var(--surface)] px-1 text-[11px] leading-[14px] text-[var(--text-muted)] shadow-[0_0_0_1px_var(--border)]" style={{ top: `calc(${(y(ftpWatts) / height) * 100}% - 2px)` }}>FTP {ftpWatts}&nbsp;W</span>
      ) : null}
    </>
  );
  return { label, plot, height, y };
}

function MetricChart({ chart, values, series, spanSec, primary, bands, focusId, ftpWatts, cursor, cursorLeft }: MetricPlotProps & {
  cursor: number | null;
  cursorLeft: string | null;
}) {
  // Moving the cursor changes only the marker and readout, never the SVG or scale.
  const { label, plot, height, y } = useMemo(
    () => buildMetricPlot({ chart, values, series, spanSec, primary, bands, focusId, ftpWatts }),
    [chart, values, series, spanSec, primary, bands, focusId, ftpWatts],
  );
  const value = cursor === null ? null : values[cursor] ?? null;
  const valueTop = value === null ? null : (y(value) / height) * 100;

  return (
    <div className={primary ? '' : 'mt-2 border-t border-[var(--border)] pt-2'}>
      {label}
      <div className="relative mt-1" style={{ height }}>
        {plot}
        {cursorLeft !== null && value !== null && valueTop !== null ? (
          <>
            <span aria-hidden="true" className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface)] bg-[var(--text)]" style={{ left: cursorLeft, top: `${valueTop}%` }} />
            <span
              aria-hidden="true"
              className="metric-text pointer-events-none absolute whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[12px] font-medium leading-tight text-[var(--text)] shadow-[var(--shadow-raised)]"
              style={{
                left: cursorLeft,
                top: primary ? `${Math.min(88, Math.max(4, valueTop - 14))}%` : '50%',
                transform: `translate(${(cursor ?? 0) * series.bucketSec / spanSec > 0.5 ? 'calc(-100% - 8px)' : '8px'}, -50%)`,
              }}
            >
              {chart.metric === 'power' ? <><PowerValue watts={value} ftp={ftpWatts} />&nbsp;W</> : chart.format(value)}
              {primary && chart.metric === 'power' && ftpWatts ? <span className="block text-right font-normal text-[var(--text-muted)]">{Math.round(Math.round(value) / ftpWatts * 100)}%&nbsp;FTP</span> : null}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}

function TimelineSkeleton() {
  return (
    <div role="status" aria-label="Loading recorded data" className="space-y-3">
      <div className="skeleton h-[200px] rounded-md" />
      <div className="skeleton h-12 rounded-md" />
      <div className="skeleton h-12 rounded-md" />
    </div>
  );
}

// ---------------------------------------------------------------- blocks

/** The block label describes the plan. Its power cell describes the recorded effort. */
function StepTable({ group, workout, hasPower, ftpWatts }: { ftpWatts: number | null; group: RideReview['groups'][number]; workout?: RideWorkoutReview; hasPower: boolean }) {
  const { rows } = group;
  const hasHeartRate = rows.some((row) => row.averageHeartRateBpm !== null);
  return (
    <section className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="min-w-0 text-sm font-medium text-[var(--text)] [overflow-wrap:anywhere]">
          {group.title}
          {group.sessionId === null ? <> <span className="ml-1 font-normal tabular-nums text-[var(--text-muted)]">{formatClock(group.startSec)}–{formatClock(group.endSec)}</span></> : null}
        </h3>
        <p className="metric-text text-[13px] text-[var(--text-secondary)]">
          {formatDurationExact(group.endSec - group.startSec)} ridden
        </p>
        {workout ? <div className="basis-full text-[13px] text-[var(--text-secondary)] empty:hidden"><RideWorkoutStatus workout={workout} /></div> : null}
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full border-collapse text-[13px] [overflow-wrap:normal] [&_td]:whitespace-nowrap">
          <caption className="sr-only">Ridden blocks in order</caption>
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-[12px] text-[var(--text-muted)]">
              <th scope="col" className="py-2 pr-3 font-medium">Block</th>
              <th scope="col" className="py-2 pr-3 font-medium">Time</th>
              {hasPower ? <th scope="col" className="py-2 pr-3 text-right font-medium max-sm:pr-0">Avg power<span className="sm:hidden">{hasHeartRate ? ' / HR' : ''}</span></th> : null}
              {hasHeartRate ? <th scope="col" className={`py-2 text-right font-medium ${hasPower ? 'max-sm:hidden' : ''}`}>Avg HR</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              return (
                <tr key={row.key} className={`border-b border-[var(--border)] last:border-b-0`}>
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                    <span className="inline-flex items-center gap-2.5">
                      {row.zone === null ? (
                        <span className="inline-flex h-5 min-w-[1.75rem] items-center justify-center rounded-md border border-dashed border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-secondary)]">{row.kind === 'free' ? 'Free' : 'Lap'}</span>
                      ) : (
                        <span className="metric-text inline-flex h-5 min-w-[1.75rem] items-center justify-center rounded-md text-[12px] font-medium text-[var(--text)]" style={{ background: `var(--color-zone-${row.zone}-tint)` }}>
                          <span className="sr-only">Planned </span>Z{row.zone}
                        </span>
                      )}
                      <span className="text-[var(--text)]">{row.title}</span>
                    </span>
                  </th>
                  <td className="metric-text py-2.5 pr-3">
                    <span className="text-[var(--text)]">{formatDuration(row.riddenSec)}</span>
                  </td>
                  {hasPower ? (
                    <td className="metric-text py-2.5 pr-3 text-right text-[var(--text)]">
                      {row.averagePowerWatts === null ? '–' : <><PowerValue watts={row.averagePowerWatts} ftp={ftpWatts} />&nbsp;W</>}
                      {/* …and heart rate under power, so four columns fit a phone. */}
                      {hasHeartRate && row.averageHeartRateBpm !== null ? <span className="block text-[12px] text-[var(--text-secondary)] sm:hidden">{Math.round(row.averageHeartRateBpm)}&nbsp;bpm</span> : null}
                    </td>
                  ) : null}
                  {hasHeartRate ? <td className={`metric-text py-2.5 text-right text-[var(--text)] ${hasPower ? 'max-sm:hidden' : ''}`}>{row.averageHeartRateBpm === null ? '–' : `${Math.round(row.averageHeartRateBpm)}\u00A0bpm`}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
