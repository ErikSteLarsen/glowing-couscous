'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { buttonFocusClassName, iconButtonClassName } from '@/components/ui';
import { formatDurationExact } from '@/lib/format-duration';
import { wattsForPct } from '@/lib/workout-catalog/metrics';
import {
  describeProfileStep,
  describeWorkoutProfile,
  fitSpanLabels,
  isKeyEffort,
  levelColor,
  profileTimeTicks,
  stepTargetPct,
  stepTitle,
  type WorkoutProfileModel,
  type WorkoutProfileStep,
} from '@/lib/workout-profile';

const WIDTH = 1000;
const HEIGHT = 200;
const ZONE_FLOOR = 0.2;
const ZONE_STEP = 0.155;
/** Narrower blocks also get Previous/Next block buttons, so every block has a full-size target. */
const MIN_TARGET_PX = 44;

function clockLabel(totalSec: number): string {
  const minutes = Math.round(totalSec / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 === 0 ? `${hours}h` : `${hours}h\u00A0${minutes % 60}m`;
}

function chartSizeClassName(chartHeight: 'regular' | 'short' | 'compact'): string {
  if (chartHeight === 'compact') return 'ml-11 h-28';
  return chartHeight === 'short' ? 'ml-11 h-40' : 'ml-11 h-44 sm:h-56';
}

/** Width of an element in CSS pixels, or null until it has been measured on the client. */
function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The full-size workout profile shared by session, library, live and builder
 * views. Time runs left to right without gaps, height is %FTP (or the zone's equivalent),
 * repeated sets are unrolled and bracketed, and a phase row names each stretch.
 *
 * Pass `onSelectStep` to make steps selectable (one tab stop, arrow keys move).
 */
export function WorkoutProfile({
  model,
  label,
  ftpWatts = null,
  selectedStep = null,
  onSelectStep,
  chartHeight = 'regular',
  stepActionLabel = 'Show details',
  controlsId,
  effortLabels = false,
  showTimeLabels = true,
  allowStepper = true,
}: {
  model: WorkoutProfileModel;
  /** Names the chart; the step-by-step description is added automatically. */
  label: string;
  ftpWatts?: number | null;
  selectedStep?: number | null;
  onSelectStep?: (index: number) => void;
  /** Smaller charts keep the block list visible in the builder. */
  chartHeight?: 'regular' | 'short' | 'compact';
  /** Appended to each selectable bar's name, e.g. "Edit block" in the builder. */
  stepActionLabel?: string;
  /** Id of the panel that shows the selected step. */
  controlsId?: string;
  /** Write each key effort's watts, %FTP and duration above its bar (power charts only). */
  effortLabels?: boolean;
  /** Show elapsed-time labels below the phase row. */
  showTimeLabels?: boolean;
  allowStepper?: boolean;
}) {
  const gradientPrefix = `profile${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const descriptionId = `${gradientPrefix}-description`;
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const { steps, sets, phases } = model;
  const totalSec = Math.max(1, model.totalSec);
  const power = model.axis === 'power';
  const labelled = effortLabels && power;
  // Labelled charts keep headroom above the tallest bar for its two-line label.
  const top = Math.max(130, Math.ceil((model.maxPct * (labelled ? 1.3 : 1.08)) / 10) * 10);
  const x = (sec: number) => (sec / totalSec) * WIDTH;
  // Power charts scale by %FTP; zone charts give each zone an equal band (level 0–5) above a pause floor.
  const y = (value: number) => HEIGHT - (power ? Math.min(value, top) / top : ZONE_FLOOR + Math.max(-0.5, value) * ZONE_STEP) * HEIGHT;
  const startOf = (step: WorkoutProfileStep) => power ? step.startPct : step.startLevel;
  const endOf = (step: WorkoutProfileStep) => power ? step.endPct : step.endLevel;
  const percentTop = (value: number) => `${(y(value) / HEIGHT) * 100}%`;
  const left = (sec: number) => `${(sec / totalSec) * 100}%`;
  const ticks = profileTimeTicks(model.totalSec);
  const axisLabels = power
    ? [50, 75, 100, 125, 150, 200, 250, 300].filter((pct) => pct < top).map((pct) => ({ pct, text: ftpWatts ? String(wattsForPct(pct, ftpWatts)) : `${pct}%`, strong: pct === 100 }))
    : [1, 2, 3, 4, 5].map((zone) => ({ pct: zone - 0.5, text: `Z${zone}`, strong: false }));
  const gridPcts = power ? axisLabels.map((entry) => entry.pct) : [1, 2, 3, 4, 5];
  // Until measured, assume a phone-width chart so the server render never overflows.
  const measured = chartWidth ?? 280;
  const setFits = fitSpanLabels(sets.map((set) => ({ ...set, options: set.labels.map((text) => [text]) })), totalSec, measured);
  const phaseFits = fitSpanLabels(phases.map((phase) => ({ ...phase, options: [[phase.title, phase.detail], [phase.title]] })), totalSec, measured);
  const interactive = Boolean(onSelectStep) && steps.length > 0;
  const focusIndex = selectedStep !== null && selectedStep < steps.length ? selectedStep : 0;
  const narrowestPx = steps.reduce((least, step) => Math.min(least, (step.durationSec / totalSec) * measured), Infinity);
  const showStepper = allowStepper && interactive && narrowestPx < MIN_TARGET_PX;

  function stepBy(direction: -1 | 1) {
    if (!onSelectStep) return;
    onSelectStep(selectedStep === null ? (direction === 1 ? 0 : steps.length - 1) : Math.min(steps.length - 1, Math.max(0, selectedStep + direction)));
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    if (!onSelectStep) return;
    const current = buttonRefs.current.findIndex((button) => button === document.activeElement);
    if (current < 0) return;
    const next = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? Math.min(steps.length - 1, current + 1)
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? Math.max(0, current - 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? steps.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    onSelectStep(next);
    buttonRefs.current[next]?.focus();
  }

  const outline = (index: number) => {
    const step = steps[index];
    if (!step) return null;
    return (
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 rounded-t-[3px] border-2 border-[var(--text)]"
        style={{ left: left(step.startSec), width: `max(4px, ${(step.durationSec / totalSec) * 100}%)`, top: `calc(${percentTop(Math.max(startOf(step), endOf(step)))} - 2px)` }}
      />
    );
  };

  return (
    <div className="min-w-0">
      <p id={descriptionId} className="sr-only">{describeWorkoutProfile(model)}{model.skippedCount ? ` ${model.skippedCount} skipped ${model.skippedCount === 1 ? 'block isn’t' : 'blocks aren’t'} shown.` : ''}</p>

      {sets.length ? (
        <div aria-hidden="true" className="relative ml-11 h-6">
          {sets.map((set, index) => (
            <div key={set.startSec} className="absolute bottom-0 flex flex-col items-stretch px-px" style={{ left: left(set.startSec), width: left(set.durationSec) }} title={set.detail ?? set.labels[0]}>
              <span className="truncate px-0.5 text-center text-[11px] font-medium leading-4 text-[var(--text-secondary)]">{setFits[index] >= 0 ? set.labels[setFits[index]] : ' '}</span>
              <span className="h-1.5 rounded-t-[2px] border-x border-t border-[var(--text-muted)]" />
            </div>
          ))}
        </div>
      ) : null}

      <figure className={`relative ${chartSizeClassName(chartHeight)}`}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label={label} aria-describedby={descriptionId} className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <pattern id={`${gradientPrefix}-free`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="3" height="8" fill="var(--text-muted)" opacity=".55" />
            </pattern>
            {steps.map((step, index) => step.startLevel !== step.endLevel ? (
              <linearGradient key={step.key} id={`${gradientPrefix}-ramp-${index}`} x1="0" x2="1" y1="0" y2="0">
                <stop offset="0%" stopColor={levelColor(step.startLevel)} />
                <stop offset="100%" stopColor={levelColor(step.endLevel)} />
              </linearGradient>
            ) : null)}
          </defs>
          {gridPcts.map((pct) => (
            <line key={pct} x1={0} x2={WIDTH} y1={y(pct)} y2={y(pct)} stroke="var(--border)" strokeDasharray={pct === 100 ? '4 5' : undefined} vectorEffect="non-scaling-stroke" />
          ))}
          {ticks.map((tick) => <line key={`t${tick}`} x1={x(tick)} x2={x(tick)} y1={0} y2={HEIGHT} stroke="var(--border)" vectorEffect="non-scaling-stroke" opacity={0.6} />)}
          {steps.map((step, index) => {
            const x0 = x(step.startSec);
            const x1 = x(step.startSec + step.durationSec);
            const pause = step.kind === 'pause';
            return (
              <path
                key={step.key}
                d={`M${x0},${HEIGHT}L${x0},${y(startOf(step))}L${x1},${y(endOf(step))}L${x1},${HEIGHT}Z`}
                fill={pause ? 'var(--text-muted)' : step.free ? `url(#${gradientPrefix}-free)` : step.startLevel !== step.endLevel ? `url(#${gradientPrefix}-ramp-${index})` : levelColor(step.startLevel)}
                fillOpacity={pause ? 0.4 : step.kind === 'recovery' || step.kind === 'cooldown' || step.kind === 'warmup' ? 0.72 : 0.92}
                stroke="var(--profile-gap, var(--surface))"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          {power ? <line x1={0} x2={WIDTH} y1={y(100)} y2={y(100)} stroke="var(--text-secondary)" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" /> : null}
        </svg>

        <div aria-hidden="true" className="data pointer-events-none absolute inset-y-0 -left-11 w-10 text-right text-[11px] leading-none text-[var(--text-muted)]">
          {axisLabels.map((entry) => (
            <span key={entry.pct} className={`absolute right-0 -translate-y-1/2 ${entry.strong ? 'text-[var(--text-secondary)]' : ''}`} style={{ top: percentTop(entry.pct) }}>{entry.text}</span>
          ))}
        </div>
        {power ? (
          <span aria-hidden="true" className="data pointer-events-none absolute right-0 -translate-y-full pb-1 text-[11px] text-[var(--text-secondary)]" style={{ top: percentTop(100) }}>
            FTP{ftpWatts ? ` ${ftpWatts} W` : ''}
          </span>
        ) : null}

        {interactive ? (
          <div role="group" aria-label="Workout blocks. Use the arrow keys to move between blocks" className="absolute inset-0" onKeyDown={move}>
            {steps.map((step, index) => (
              <button
                key={step.key}
                ref={(element) => { buttonRefs.current[index] = element; }}
                type="button"
                tabIndex={index === focusIndex ? 0 : -1}
                aria-pressed={selectedStep === index}
                aria-controls={controlsId}
                aria-label={`${describeProfileStep(model, step)}. ${stepActionLabel}`}
                title={describeProfileStep(model, step)}
                onClick={() => onSelectStep?.(index)}
                className={`absolute inset-y-0 cursor-pointer rounded-t-[3px] control-hover:bg-[color-mix(in_oklch,var(--text)_8%,transparent)] ${buttonFocusClassName}`}
                style={{ left: left(step.startSec), width: left(step.durationSec) }}
              />
            ))}
          </div>
        ) : null}
        {labelled ? steps.map((step) => {
          const target = isKeyEffort(step) ? stepTargetPct(model.blocks[step.blockIndex], step, ftpWatts) : null;
          if (!target) return null;
          const widthPx = (step.durationSec / totalSec) * measured;
          const pct = pctText(target);
          const watts = ftpWatts ? wattsText(target, ftpWatts) : null;
          const detail = `${watts ? `${pct}%, ` : ''}${formatDurationExact(step.durationSec)}`;
          // Rough text widths (0.6em per glyph plus padding) keep neighbouring labels apart.
          const wide = widthPx >= Math.max(textWidth(watts ? `${watts} W` : `${pct}%`, 14), textWidth(detail, 11));
          if (!wide && widthPx < textWidth(`${pct}%`, 11)) return null;
          return (
            <span
              key={step.key}
              aria-hidden="true"
              className="data pointer-events-none absolute flex -translate-x-1/2 -translate-y-[calc(100%+4px)] flex-col items-center whitespace-nowrap rounded-[4px] bg-[color-mix(in_oklch,var(--surface)_85%,transparent)] px-1 leading-tight"
              style={{ left: left(step.startSec + step.durationSec / 2), top: percentTop(Math.max(step.startPct, step.endPct)) }}
            >
              {wide ? (
                <>
                  <span className="text-[14px] font-semibold text-[var(--text)]">{watts ? <>{watts}<span className="ml-0.5 text-[11px] font-normal text-[var(--text-muted)]">W</span></> : `${pct}%`}</span>
                  <span className="text-[11px] text-[var(--text-secondary)]">{detail}</span>
                </>
              ) : <span className="text-[11px] font-semibold text-[var(--text)]">{pct}%</span>}
            </span>
          );
        }) : null}
        {selectedStep !== null ? outline(selectedStep) : null}
      </figure>

      <div ref={chartRef} className="ml-11">
        {phases.length ? (
          <div aria-hidden="true" className="relative mt-1.5 h-9">
            {phases.map((phase, index) => (
              <div key={phase.startSec} className="absolute inset-y-0 overflow-hidden border-l border-[var(--border-strong)] pl-1" style={{ left: left(phase.startSec), width: left(phase.durationSec) }} title={`${phase.title} – ${phase.detail}`}>
                {phaseFits[index] >= 0 ? (
                  <>
                    <span className="block truncate text-[12px] font-medium leading-4 text-[var(--text)]">{phase.title}</span>
                    {phaseFits[index] === 0 ? <span className="data block truncate text-[11px] leading-4 text-[var(--text-secondary)]">{phase.detail}</span> : null}
                  </>
                ) : null}
              </div>
            ))}
          </div>
        ) : null}
        {showTimeLabels ? (
          <div aria-hidden="true" className="data relative mt-1 h-4 text-[11px] leading-none text-[var(--text-muted)]">
            <span className="absolute left-0">0</span>
            {ticks.map((tick) => <span key={tick} className="absolute -translate-x-1/2 max-sm:[&:nth-child(odd)]:hidden" style={{ left: left(tick) }}>{clockLabel(tick)}</span>)}
            <span className="absolute right-0">{clockLabel(totalSec)}</span>
          </div>
        ) : null}
      </div>

      {showStepper ? (
        <div className="ml-11 mt-3 flex items-center gap-2">
          <button type="button" aria-label="Previous block" aria-controls={controlsId} disabled={selectedStep === 0} onClick={() => stepBy(-1)} className={iconButtonClassName}>
            <ChevronLeft aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
          <p className="data min-w-0 flex-1 text-center text-[13px] text-[var(--text-secondary)]">
            {selectedStep === null ? `${steps.length} blocks` : `Block ${selectedStep + 1} of ${steps.length}`}
          </p>
          <button type="button" aria-label="Next block" aria-controls={controlsId} disabled={selectedStep === steps.length - 1} onClick={() => stepBy(1)} className={iconButtonClassName}>
            <ChevronRight aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

type TargetPct = { start: number; end: number; ramp: boolean };

/** "92", "95–100" for a range, "45 → 78" for a ramp. */
function spanText(start: number, end: number, ramp: boolean): string {
  return start === end ? String(start) : ramp ? `${start} → ${end}` : `${start}–${end}`;
}

function pctText(target: TargetPct): string {
  return spanText(Math.round(target.start), Math.round(target.end), target.ramp);
}

function wattsText(target: TargetPct, ftpWatts: number): string {
  return spanText(wattsForPct(target.start, ftpWatts), wattsForPct(target.end, ftpWatts), target.ramp);
}

/** Approximate rendered width of a chart label, padding included. */
function textWidth(text: string, fontPx: number): number {
  return text.length * fontPx * 0.6 + 12;
}

/** A profile with its own selection readout, for read-only pages that have no separate inspector. */
export function WorkoutProfileExplorer({ model, label, ftpWatts = null, hint = 'Select a block to see its target and cue.' }: { model: WorkoutProfileModel; label: string; ftpWatts?: number | null; hint?: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const panelId = useId();
  const step = selected === null ? null : model.steps[selected];
  const block = step ? model.blocks[step.blockIndex] : null;
  const target = step && block ? stepTargetPct(block, step, ftpWatts) : null;
  const color = step ? levelColor((step.startLevel + step.endLevel) / 2) : null;
  const bigNumber = 'data whitespace-nowrap text-xl sm:text-2xl font-medium leading-none tracking-[-0.02em] text-[var(--text)]';
  return (
    <div className="space-y-3">
      <WorkoutProfile model={model} label={label} ftpWatts={ftpWatts} selectedStep={selected} onSelectStep={setSelected} controlsId={panelId} effortLabels showTimeLabels={false} allowStepper={false} />
      <div id={panelId} aria-live="polite" className="ml-11 grid min-h-21 max-[360px]:ml-0 max-[360px]:min-h-25 content-center border-t border-[var(--border)] pt-4 leading-4 sm:min-h-17 lg:min-h-12">
        {step && block && color ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 sm:gap-x-4 [overflow-wrap:anywhere]">
            <p className="flex items-center gap-2 text-[13px] max-sm:w-full text-[var(--text-secondary)]">
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
              <span>{step.repetition ? `Rep ${step.repetition.index} of ${step.repetition.of}, ` : ''}{stepTitle(step)}</span>
              {step.kind === 'pause' ? null : <span className="data text-[var(--text-muted)]">Z{step.zone}</span>}
            </p>
            {target ? (
              <>
                {ftpWatts ? <span className={bigNumber}>{wattsText(target, ftpWatts)}<span className="ml-1 text-[14px] font-normal text-[var(--text-muted)]">W</span></span> : null}
                <span className="data inline-flex items-baseline gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[17px] font-semibold leading-none" style={{ background: `color-mix(in oklch, ${color} 16%, transparent)`, color: `color-mix(in oklch, ${color} 62%, var(--text))` }}>
                  {pctText(target)}%<span className="text-[12px] font-medium">FTP</span>
                </span>
              </>
            ) : block.targetLabel ? <span className="data text-[17px] font-medium text-[var(--text)]">{block.targetLabel}</span> : null}
            <span className={bigNumber}>{formatDurationExact(step.durationSec)}</span>
            {block.note ? <p className="text-[12px] text-[var(--text-secondary)] sm:text-[13px]">{block.note}</p> : null}
          </div>
        ) : <p className="text-[12px] text-[var(--text-secondary)]">{hint}</p>}
      </div>
    </div>
  );
}
