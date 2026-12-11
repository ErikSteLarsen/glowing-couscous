'use client';

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { RideWorkoutStatus } from '@/components/RideParts';
import { dangerTextClassName, sectionHeadingClassName, Surface } from '@/components/ui';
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
import type { RidePlan } from '@/lib/ride/ride-plan';
import { formatDuration, formatDurationExact } from '@/lib/format-duration';
import { pctColor } from '@/lib/workout-profile';

type Telemetry = { distanceMeters: number | null; elevationGainMeters: number | null; points: ActivitySeriesPoint[] };

/** Left gutter for the vertical axis labels; every chart shares it so one cursor lines up across them. */
const GUTTER_PX = 44;

/**
 * What a recorded activity shows first: the recorded totals, one time axis of every
 * recorded measurement with the plan drawn faintly behind power, and how each planned
 * block went. The side column (note, the workout) comes from the page.
 */
export function RecordedActivityReview({
  activityId,
  sport,
  durationSec,
  ftpWatts,
  execution,
  overview,
  focusId,
  legacyPlan,
  tss,
  plannedSec,
  side,
}: {
  activityId: number;
  sport: string;
  durationSec: number;
  ftpWatts: number | null;
  execution: RideExecution | null;
  overview: RideOverview | null;
  focusId: number | null;
  legacyPlan?: { sessionId: number; plan: RidePlan };
  /** "73 TSS" or "No TSS", as saved with the activity. */
  tss: string;
  plannedSec: number | null;
  /** The page's side column (note, the workout); without one the review takes the full width. */
  side?: ReactNode;
}) {
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/activity-imports/${activityId}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json().catch(() => ({})) as { error?: string; telemetry?: Telemetry };
        if (!response.ok || !result.telemetry) throw new Error(result.error || 'Could not load the recorded data. Reload the page to try again.');
        return result.telemetry;
      })
      .then((result) => { if (!controller.signal.aborted) setTelemetry(result); })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : 'Could not load the recorded data. Reload the page to try again.');
      });
    return () => controller.abort();
  }, [activityId]);

  const derived = useMemo(() => {
    if (!telemetry) return null;
    return {
      series: buildReviewSeries(telemetry.points, durationSec, sport),
      summary: summarizeRecording(telemetry.points, durationSec),
      ride: execution ? buildRideReview(execution, telemetry.points, durationSec, focusId, legacyPlan) : null,
    };
  }, [telemetry, durationSec, sport, execution, focusId, legacyPlan]);

  const rideWorkouts = new Map(overview?.workouts.map((workout) => [workout.sessionId, workout]));
  const timeDetail = (overview ? describeRideTime(overview) : null) ?? (plannedSec ? `of ${formatDuration(plannedSec)} planned` : null);

  return (
    <div className="space-y-6">
      <RecordedStats
        durationSec={durationSec}
        timeDetail={timeDetail}
        distanceMeters={telemetry?.distanceMeters ?? null}
        elevationGainMeters={telemetry?.elevationGainMeters ?? null}
        summary={derived?.summary ?? null}
        sport={sport}
        tss={tss}
        ftpWatts={ftpWatts}
        loading={!telemetry && !error}
      />
      <div className="@container">
        <div className={`flex flex-col gap-6 ${side ? '@4xl:grid @4xl:grid-cols-[minmax(0,1fr)_320px] @4xl:items-start' : ''}`}>
          <div className="min-w-0 space-y-6">
            <Surface aria-labelledby="recorded-timeline-heading" className="min-w-0 space-y-3">
              <div>
                <h2 id="recorded-timeline-heading" className={sectionHeadingClassName}>{sport === 'BIKING' ? 'What you rode' : 'What you did'}</h2>
                <p className="mt-1 text-[13px] text-[var(--text-secondary)]">Hover or use the arrow keys to read every value at one time.</p>
              </div>
              {error ? <p role="alert" className={dangerTextClassName}>{error}</p> : null}
              {!derived && !error ? <TimelineSkeleton /> : null}
              {derived ? <Timeline series={derived.series} ride={derived.ride} focusId={focusId} ftpWatts={ftpWatts} sport={sport} /> : null}
            </Surface>
            {derived?.ride?.groups.length ? (
              <Surface aria-labelledby="step-results-heading" className="min-w-0 space-y-4">
                <h2 id="step-results-heading" className={sectionHeadingClassName}>Block by block</h2>
                {derived.ride.groups.map((group) => (
                  <StepTable key={group.startSec} group={group} workout={group.sessionId === null ? undefined : rideWorkouts.get(group.sessionId)} hasPower={Boolean(derived.series.metrics.power)} />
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

function RecordedStats({ durationSec, timeDetail, distanceMeters, elevationGainMeters, summary, sport, tss, ftpWatts, loading }: {
  durationSec: number;
  timeDetail: string | null;
  distanceMeters: number | null;
  elevationGainMeters: number | null;
  summary: RecordingSummary | null;
  sport: string;
  tss: string;
  ftpWatts: number | null;
  loading: boolean;
}) {
  const stats: Array<{ label: string; value: string; unit?: string; detail?: string | null }> = [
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
      detail: speed === null ? null : sport === 'RUNNING' ? `${formatPace(1000 / speed)} /km avg` : `${(speed * 3.6).toFixed(1)} km/h avg`,
    });
  }
  if (summary?.averagePowerWatts != null) {
    stats.push({
      label: 'Avg power',
      value: String(Math.round(summary.averagePowerWatts)),
      unit: 'W',
      detail: summary.normalizedPowerWatts === null ? null : `NP ${Math.round(summary.normalizedPowerWatts)} W`,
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
      unit: sport === 'RUNNING' ? 'spm' : 'rpm',
      detail: elevationGainMeters === null ? null : `${Math.round(elevationGainMeters)} m climbed`,
    });
  } else if (elevationGainMeters !== null) {
    stats.push({ label: 'Elevation gain', value: String(Math.round(elevationGainMeters)), unit: 'm' });
  }

  return (
    <dl aria-busy={loading || undefined} className="grid grid-cols-2 border-y border-[var(--border)] sm:grid-cols-3 lg:grid-cols-6">
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0 border-[var(--border)] px-3 py-3 max-sm:odd:pl-0 max-sm:even:border-l max-sm:[&:nth-child(n+3)]:border-t sm:border-l sm:first:border-l-0 sm:first:pl-0 lg:px-4 lg:first:pl-0">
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
  /** Lower values are better and drawn higher (pace). */
  inverse?: boolean;
  fill?: boolean;
};

const CHARTS: ChartDefinition[] = [
  { metric: 'power', label: 'Power', unit: 'W', format: (value) => `${Math.round(value)} W`, tick: (value) => String(Math.round(value)) },
  { metric: 'heartRate', label: 'Heart rate', unit: 'bpm', format: (value) => `${Math.round(value)} bpm`, tick: (value) => String(Math.round(value)) },
  { metric: 'pace', label: 'Pace', unit: '/km', inverse: true, format: (value) => `${formatPace(value)} /km`, tick: formatPace },
  { metric: 'cadence', label: 'Cadence', unit: 'rpm', format: (value) => `${Math.round(value)} rpm`, tick: (value) => String(Math.round(value)) },
  { metric: 'speed', label: 'Speed', unit: 'km/h', format: (value) => `${(value * 3.6).toFixed(1)} km/h`, tick: (value) => String(Math.round(value * 3.6)) },
  { metric: 'elevation', label: 'Elevation', unit: 'm', fill: true, format: (value) => `${Math.round(value)} m`, tick: (value) => String(Math.round(value)) },
];

function formatPace(secondsPerKm: number) {
  const rounded = Math.round(secondsPerKm);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`;
}

function formatClock(seconds: number) {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}` : `${minutes}:${String(rest).padStart(2, '0')}`;
}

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
  // Pace spikes (a stop) would flatten the line; read the scale from the steady 2nd–98th percentile.
  const low = chart.inverse ? sorted[Math.floor(sorted.length * 0.02)] : sorted[0];
  const high = chart.inverse ? sorted[Math.ceil(sorted.length * 0.98) - 1] : sorted.at(-1)!;
  const pad = Math.max((high - low) * 0.08, chart.metric === 'speed' ? 0.5 : 1);
  const min = floor ?? Math.max(0, low - pad);
  const max = high + pad;
  // Ask for more than shown: a narrow strip still gets two or three labelled values.
  const inside = (count: number) => axisTicks(min, max, count).filter((tick) => tick >= min && tick <= max);
  const ticks = inside(4).length >= 2 ? inside(4) : inside(7);
  return { min, max, ticks };
}

/** "Tempo Trio · Tempo" or "Free ride": the part of the ride, and the block within it, at `seconds`. */
function partAt(ride: RideReview | null, seconds: number) {
  const band = ride?.bands.find((candidate) => seconds >= candidate.startSec && seconds < candidate.endSec) ?? ride?.bands.at(-1);
  if (!ride || !band) return null;
  const group = ride.groups.find((candidate) => candidate.startSec === band.startSec);
  let start = band.startSec;
  for (const row of group?.rows ?? []) {
    if (row.kind === 'not-done') continue;
    if (seconds < start + row.riddenSec) return row.kind === 'step' ? `${band.title} · ${row.title}` : band.title;
    start += row.riddenSec;
  }
  return band.title;
}

/** Rough width of a segment label at 11px, with its padding. */
/** Labels at the edges stay inside the chart: the first starts at its tick, the last ends at it. */
function tickLabelTransform(tick: number, fraction: number) {
  if (tick === 0) return 'none';
  return fraction > 0.97 ? 'translateX(-100%)' : 'translateX(-50%)';
}

function readoutShift(fraction: number) {
  if (fraction > 0.85) return '-100%';
  return fraction < 0.05 ? '0' : '-50%';
}

const bandLabelFits = (title: string, widthPx: number) => widthPx >= title.length * 6.2 + 8;

function Timeline({ series, ride, focusId, ftpWatts, sport }: {
  series: ReviewSeries;
  ride: RideReview | null;
  focusId: number | null;
  ftpWatts: number | null;
  sport: string;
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
  const notDoneSec = ride?.notDoneSec ?? 0;
  const spanSec = series.durationSec + notDoneSec;
  const showPlan = Boolean(ride?.shapes.length && series.metrics.power);
  const hasFreeRide = ride?.bands.some((band) => band.sessionId === null);
  // Running cadence is steps per minute.
  const charts = CHARTS.filter((chart) => series.metrics[chart.metric]).map((chart) => (
    chart.metric === 'cadence' && sport === 'RUNNING'
      ? { ...chart, unit: 'spm', format: (value: number) => `${Math.round(value)}\u00A0spm` }
      : chart
  ));

  if (!charts.length && !ride?.bands.length) {
    return <p className="text-[13px] text-[var(--text-secondary)]">This activity has no recorded data to chart.</p>;
  }

  const xFraction = (seconds: number) => seconds / spanSec;
  const cursorSec = cursor === null ? null : Math.min(series.durationSec, (cursor + 0.5) * series.bucketSec);
  const cursorLeft = cursorSec === null ? null : `calc(${GUTTER_PX}px + (100% - ${GUTTER_PX}px) * ${xFraction(cursorSec)})`;

  function readout(index: number) {
    const seconds = Math.min(series.durationSec, index * series.bucketSec);
    const time = [formatClock(seconds), partAt(ride, seconds)].filter(Boolean).join(' · ');
    const parts = charts.flatMap((chart) => {
      const value = series.metrics[chart.metric]?.[index];
      return value === null || value === undefined ? [] : [`${chart.label} ${chart.format(value)}`];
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
    const minute = Math.max(1, Math.round(60 / series.bucketSec));
    const step = event.shiftKey ? minute * 5 : minute;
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
      {showPlan || hasFreeRide || notDoneSec > 0 ? (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[var(--text-secondary)]" aria-hidden="true">
          {series.metrics.power ? <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm" style={{ background: ftpWatts ? pctColor(80) : 'var(--brand)' }} />Your power</span> : null}
          {showPlan ? <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm bg-[var(--border-strong)]" />Plan</span> : null}
          {hasFreeRide ? <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm border border-dashed border-[var(--border-strong)]" />Free ride</span> : null}
          {notDoneSec ? <span className="inline-flex items-center gap-1.5"><i className="review-hatch h-2.5 w-3.5 rounded-sm border border-[var(--border-strong)]" />Not done</span> : null}
        </div>
      ) : null}
      <div
        ref={plotRef}
        role="group"
        tabIndex={0}
        aria-label="Recorded data over time"
        aria-describedby={descriptionId}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={(event) => { if (event.pointerType === 'mouse') setCursor(null); }}
        onBlur={() => { setCursor(null); setAnnounce(''); }}
        className="relative touch-pan-y select-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] focus-visible:ring-offset-4 focus-visible:ring-offset-[var(--surface)]"
      >
        <p id={descriptionId} className="sr-only">Use the left and right arrow keys to move through the activity a minute at a time, with Shift for five minutes. Every value at that time is read out.</p>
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
            shapes={chart.metric === 'power' ? ride?.shapes : undefined}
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
              className="metric-text pointer-events-none absolute -top-1 -translate-y-full whitespace-nowrap rounded-md bg-[var(--text)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--background)]"
              style={{ left: cursorLeft, top: ride?.bands.length ? 20 : 0, transform: `translate(${readoutShift(xFraction(cursorSec))}, -100%)` }}
            >
              {[formatClock(cursorSec), partAt(ride, cursorSec)].filter(Boolean).join('\u00A0· ')}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}

function rolling(values: Array<number | null>, window: number) {
  if (window <= 1) return values;
  return values.map((_, index) => {
    let sum = 0;
    let count = 0;
    for (let offset = index - window + 1; offset <= index; offset += 1) {
      const value = values[offset];
      if (value === null || value === undefined) continue;
      sum += value;
      count += 1;
    }
    return count ? sum / count : null;
  });
}

/** The focused workout stands out, free riding stays visible, other workouts recede. */
function bandFillOpacity(sessionId: number | null, focusId: number | null) {
  if (sessionId !== null && sessionId === focusId) return 0.18;
  return sessionId === null ? 0.16 : 0.05;
}

function MetricChart({ chart, values, series, spanSec, primary, shapes, bands, focusId, ftpWatts, cursor, cursorLeft }: {
  chart: ChartDefinition;
  values: Array<number | null>;
  series: ReviewSeries;
  spanSec: number;
  primary: boolean;
  shapes?: RideReview['shapes'];
  bands?: RideReview['bands'];
  focusId: number | null;
  ftpWatts: number | null;
  cursor: number | null;
  cursorLeft: string | null;
}) {
  const hatchId = useId();
  const width = 1000;
  const height = primary ? 200 : 64;
  const planWatts = shapes?.reduce((max, shape) => Math.max(max, shape.startWatts, shape.endWatts), 0) ?? 0;
  const powerReference = chart.metric === 'power'
    ? Math.max(...values.filter((value): value is number => value !== null), planWatts, ftpWatts ? ftpWatts * 1.05 : 1) * 1.06
    : 0;
  const scale: Scale = chart.metric === 'power'
    ? { min: 0, max: powerReference, ticks: axisTicks(0, powerReference, 5).filter((tick) => tick <= powerReference) }
    : scaleFor(values, chart);

  const x = (seconds: number) => (seconds / spanSec) * width;
  const y = (value: number) => {
    const fraction = (value - scale.min) / (scale.max - scale.min || 1);
    const bounded = Math.min(1, Math.max(0, chart.inverse ? 1 - fraction : fraction));
    return height - bounded * height;
  };
  const columnWidth = x(series.bucketSec);
  const smooth = chart.metric === 'power' && ftpWatts ? rolling(values, Math.max(1, Math.round(30 / series.bucketSec))) : null;

  // One path per recorded stretch; a gap longer than a reading's hold breaks the line.
  const lines: string[] = [];
  let current = '';
  values.forEach((value, index) => {
    if (value === null) { if (current) lines.push(current); current = ''; return; }
    const point = `${x((index + 0.5) * series.bucketSec).toFixed(1)},${y(value).toFixed(1)}`;
    current += current ? ` L${point}` : `M${point}`;
  });
  if (current) lines.push(current);

  const recordedEnd = x(series.durationSec);
  const value = cursor === null ? null : values[cursor] ?? null;
  const average = (() => {
    const present = values.filter((entry): entry is number => entry !== null);
    return present.length ? present.reduce((sum, entry) => sum + entry, 0) / present.length : null;
  })();
  const valueTop = value === null ? null : (y(value) / height) * 100;
  const range = (() => {
    const present = values.filter((entry): entry is number => entry !== null);
    return present.length ? { low: Math.min(...present), high: Math.max(...present) } : null;
  })();

  return (
    <div className={primary ? '' : 'mt-2 border-t border-[var(--border)] pt-2'}>
      {primary && chart.metric === 'power' ? null : (
        <div className="flex items-baseline justify-between text-[12px]" style={{ marginLeft: GUTTER_PX }}>
          <span className="font-medium text-[var(--text)]">{chart.label}</span>
          {chart.metric === 'elevation' && range ? <span className="metric-text text-[var(--text-secondary)]">{chart.tick(range.low)}–{chart.format(range.high)}</span>
            : average !== null ? <span className="metric-text text-[var(--text-secondary)]">{chart.format(average)} avg</span> : null}
        </div>
      )}
      <div className="relative mt-1" style={{ height }}>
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
          <defs>
            <pattern id={hatchId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--border-strong)" strokeWidth="2" />
            </pattern>
          </defs>
          {scale.ticks.map((tick) => (
            <line key={tick} x1="0" x2={width} y1={y(tick)} y2={y(tick)} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          ))}
          {bands?.map((band) => (
            <rect key={band.startSec} x={x(band.startSec)} y="0" width={x(band.endSec) - x(band.startSec)} height={height}
              fill={band.sessionId !== null && band.sessionId === focusId ? 'var(--brand)' : 'var(--border-strong)'}
              fillOpacity={bandFillOpacity(band.sessionId, focusId)}
              stroke="var(--surface)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {shapes?.map((shape) => (
            <path
              key={shape.startSec}
              d={`M${x(shape.startSec)},${height} L${x(shape.startSec)},${y(shape.startWatts)} L${x(shape.endSec)},${y(shape.endWatts)} L${x(shape.endSec)},${height} Z`}
              fill="var(--border-strong)"
              fillOpacity="0.55"
            />
          ))}
          {smooth && ftpWatts ? values.map((entry, index) => entry === null ? null : (
            <rect
              key={index}
              x={x(index * series.bucketSec)}
              y={y(entry)}
              width={columnWidth + 0.6}
              height={height - y(entry)}
              fill={pctColor(((smooth[index] ?? entry) / ftpWatts) * 100)}
              fillOpacity="0.85"
              shapeRendering="crispEdges"
            />
          )) : null}
          {chart.fill || (chart.metric === 'power' && !smooth) ? lines.map((line, index) => (
            <path key={`fill-${index}`} d={`${line} V${height} H${line.slice(1).split(',')[0]} Z`} fill={chart.metric === 'power' ? 'var(--brand)' : 'var(--text-muted)'} fillOpacity="0.16" />
          )) : null}
          {lines.map((line, index) => (
            <path
              key={index}
              d={line}
              fill="none"
              stroke={smooth ? 'color-mix(in srgb, var(--text) 55%, transparent)' : chart.metric === 'power' ? 'var(--brand)' : 'var(--text-secondary)'}
              strokeWidth={smooth ? 1 : 1.5}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ))}
          {chart.metric === 'power' && ftpWatts && ftpWatts < scale.max ? (
            <line x1="0" x2={width} y1={y(ftpWatts)} y2={y(ftpWatts)} stroke="var(--text-muted)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
          ) : null}
          {spanSec > series.durationSec ? (
            <>
              <rect x={recordedEnd} y="0" width={width - recordedEnd} height={height} fill={`url(#${hatchId})`} opacity="0.6" />
              <line x1={recordedEnd} x2={recordedEnd} y1="0" y2={height} stroke="var(--text-secondary)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            </>
          ) : null}
        </svg>
        {chart.metric === 'power' && ftpWatts && ftpWatts < scale.max ? (
          <span aria-hidden="true" className="metric-text pointer-events-none absolute right-0 -translate-y-full rounded-sm bg-[var(--surface)] px-1 text-[11px] leading-[14px] text-[var(--text-muted)] shadow-[0_0_0_1px_var(--border)]" style={{ top: `calc(${(y(ftpWatts) / height) * 100}% - 2px)` }}>FTP {ftpWatts}&nbsp;W</span>
        ) : null}
        {primary && spanSec > series.durationSec && (spanSec - series.durationSec) / spanSec > 0.08 ? (
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2 whitespace-nowrap text-[11px] text-[var(--text-secondary)] max-sm:hidden" style={{ left: `calc(${GUTTER_PX}px + (100% - ${GUTTER_PX}px) * ${series.durationSec / spanSec} + 8px)` }}>Not done</span>
        ) : null}

        {cursorLeft !== null && value !== null && valueTop !== null ? (
          <>
            <span aria-hidden="true" className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--surface)] bg-[var(--text)]" style={{ left: cursorLeft, top: `${valueTop}%` }} />
            <span
              aria-hidden="true"
              className="metric-text pointer-events-none absolute whitespace-nowrap rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[12px] font-medium leading-tight text-[var(--text)] shadow-[var(--shadow-raised)]"
              style={{
                left: cursorLeft,
                top: primary ? `${Math.min(88, Math.max(4, valueTop - 14))}%` : '50%',
                transform: `translate(${(cursor ?? 0) * series.bucketSec / spanSec > 0.8 ? 'calc(-100% - 8px)' : '8px'}, -50%)`,
              }}
            >
              {chart.format(value)}
              {primary && chart.metric === 'power' && ftpWatts ? <span className="ml-1 font-normal text-[var(--text-muted)]">{Math.round(value / ftpWatts * 100)}%&nbsp;FTP</span> : null}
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

/** A ramp reads low to high, whichever way it runs: "117–156 W". */
function formatWatts(range: { low: number; high: number }) {
  const low = Math.round(Math.min(range.low, range.high));
  const high = Math.round(Math.max(range.low, range.high));
  return low === high ? `${low} W` : `${low}–${high} W`;
}

function formatWattsDiff(diff: number) {
  if (diff === 0) return '±0\u00A0W';
  return `${diff > 0 ? '+' : '−'}${Math.abs(diff)}\u00A0W`;
}

function StepTable({ group, workout, hasPower }: { group: RideReview['groups'][number]; workout?: RideWorkoutReview; hasPower: boolean }) {
  const { rows } = group;
  const hasHeartRate = rows.some((row) => row.averageHeartRateBpm !== null);
  const hasTargets = rows.some((row) => row.targetWatts !== null);
  return (
    <section className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium text-[var(--text)]">
          {group.title}
          {group.sessionId === null ? <> <span className="ml-1 font-normal tabular-nums text-[var(--text-muted)]">{formatClock(group.startSec)}–{formatClock(group.endSec)}</span></> : null}
        </h3>
        <p className="metric-text text-[13px] text-[var(--text-secondary)]">
          {formatDurationExact(group.endSec - group.startSec)} ridden
          {workout ? workout.completionPct === null ? ' · Completion unavailable' : ` · ${workout.completionPct}% done` : ''}
        </p>
        {workout ? <div className="basis-full text-[13px] text-[var(--text-secondary)] empty:hidden"><RideWorkoutStatus workout={workout} /></div> : null}
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full border-collapse text-[13px] [overflow-wrap:normal] [&_td]:whitespace-nowrap">
          <caption className="sr-only">What you rode in order, each planned block next to what was recorded during it, then blocks not done</caption>
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-[12px] text-[var(--text-muted)]">
              <th scope="col" className="py-2 pr-3 font-medium">Block</th>
              <th scope="col" className="py-2 pr-3 font-medium">Time</th>
              {hasTargets ? <th scope="col" className="py-2 pr-3 text-right font-medium max-sm:hidden">Target</th> : null}
              {hasPower ? <th scope="col" className="py-2 pr-3 text-right font-medium max-sm:pr-0">Avg power<span className="sm:hidden">{hasHeartRate ? ' · HR' : ''}</span></th> : null}
              {hasPower && hasTargets ? <th scope="col" className="py-2 pr-3 text-right font-medium max-sm:hidden">vs target</th> : null}
              {hasHeartRate ? <th scope="col" className={`py-2 text-right font-medium ${hasPower ? 'max-sm:hidden' : ''}`}>Avg HR</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const planned = row.plannedSec;
              const short = row.kind === 'step' && planned !== null && row.riddenSec < planned - 5;
              const long = row.kind === 'step' && planned !== null && row.riddenSec > planned + 5;
              const middle = row.targetWatts ? (row.targetWatts.low + row.targetWatts.high) / 2 : null;
              const diff = row.kind === 'step' && middle !== null && row.averagePowerWatts !== null ? Math.round(row.averagePowerWatts - middle) : null;
              return (
                <tr key={row.key} className={`border-b border-[var(--border)] last:border-b-0 ${row.kind === 'not-done' ? 'text-[var(--text-muted)]' : ''}`}>
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                    <span className="inline-flex items-center gap-2.5">
                      {row.zone === null ? (
                        <span className="inline-flex h-5 min-w-[1.75rem] items-center justify-center rounded-md border border-dashed border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-secondary)]">{row.kind === 'free' ? 'Free' : 'Lap'}</span>
                      ) : (
                        <span className={`metric-text inline-flex h-5 min-w-[1.75rem] items-center justify-center rounded-md text-[11px] font-semibold text-[var(--background)] ${row.kind === 'not-done' ? 'opacity-60' : ''}`} style={{ background: `var(--color-zone-${row.zone})` }}>Z{row.zone}</span>
                      )}
                      <span className={row.kind === 'not-done' ? 'text-[var(--text-secondary)]' : 'text-[var(--text)]'}>{row.title}</span>
                    </span>
                  </th>
                  <td className="metric-text py-2.5 pr-3">
                    {row.kind === 'not-done' ? <span className="text-[var(--text-muted)]">Not done</span>
                      : short ? <span><span className="text-[var(--status-warning)]">{formatDuration(row.riddenSec)}</span><span className="text-[var(--text-muted)] max-sm:block"> of {formatDuration(planned!)}</span></span>
                        : long ? <span><span className="text-[var(--text)]">{formatDuration(row.riddenSec)}</span><span className="text-[var(--text-muted)] max-sm:block"> of {formatDuration(planned!)}</span></span>
                          : <span className="text-[var(--text)]">{formatDuration(row.riddenSec)}</span>}
                  </td>
                  {hasTargets ? <td className="metric-text py-2.5 pr-3 text-right text-[var(--text-secondary)] max-sm:hidden">{row.targetWatts ? formatWatts(row.targetWatts) : '–'}</td> : null}
                  {hasPower ? (
                    <td className="metric-text py-2.5 pr-3 text-right text-[var(--text)]">
                      {row.averagePowerWatts === null ? '–' : `${Math.round(row.averagePowerWatts)}\u00A0W`}
                      {/* Phones drop the Target column, so the target sits under the result. */}
                      {row.targetWatts ? <span className="block text-[12px] text-[var(--text-muted)] sm:hidden">of {formatWatts(row.targetWatts)}</span> : null}
                      {/* …and heart rate under power, so four columns fit a phone. */}
                      {hasHeartRate && row.averageHeartRateBpm !== null ? <span className="block text-[12px] text-[var(--text-secondary)] sm:hidden">{Math.round(row.averageHeartRateBpm)}&nbsp;bpm</span> : null}
                    </td>
                  ) : null}
                  {hasPower && hasTargets ? <td className="metric-text py-2.5 pr-3 text-right text-[var(--text-secondary)] max-sm:hidden">{diff === null ? '' : formatWattsDiff(diff)}</td> : null}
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
