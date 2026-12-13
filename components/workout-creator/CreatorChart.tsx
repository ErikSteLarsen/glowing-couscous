import { useEffect, useId, useRef, useState } from 'react';
import {
  creatorProfile, formatLength, formatWorkoutTime, powerZone, stepName,
  type CreatorSegment, type CreatorStep,
} from '@/lib/workout-creator/tree';

export type Selection = { path: number[]; recovery?: boolean };

export function selectionId(selection: Selection | null) {
  return selection ? selection.path.join('.') + (selection.recovery ? ':rest' : '') : '';
}

export function zoneColor(power: number) {
  const zone = powerZone(power);
  const bounds = [50, 65, 75, 90, 105, 125];
  const progress = Math.min(1, Math.max(0, (power - bounds[zone - 1]) / (bounds[zone] - bounds[zone - 1])));
  const position = Math.min(4, Math.max(0, zone - 1 + progress - 0.5));
  const low = Math.floor(position) + 1;
  const high = Math.min(5, low + 1);
  return `color-mix(in oklch, var(--color-zone-${high}) ${(position % 1) * 100}%, var(--color-zone-${low}))`;
}

export function powerText(step: CreatorStep, ftp: number | null) {
  if (step.type === 'free') return 'By feel · no ERG';
  if (step.legacy && step.legacy.target?.metric !== 'power') {
    const target = step.legacy.target;
    return target?.metric === 'hr' ? `${target.low}–${target.high} ${target.mode === 'absolute' ? 'bpm' : '% HR'}`
      : target ? `RPE ${target.low}–${target.high}` : `Zone ${step.legacy.zone}`;
  }
  const ramp = step.type === 'ramp' && step.start !== step.end;
  const pct = ramp ? `${step.start}→${step.end}%` : `${step.start}%`;
  if (!ftp) return pct;
  const watts = (value: number) => Math.round(value / 100 * ftp);
  return `${pct} · ${ramp ? `${watts(step.start)}→${watts(step.end)}` : watts(step.start)} W`;
}

function segmentLabel(segment: CreatorSegment, ftp: number | null) {
  const { step, recovery } = segment;
  return `${recovery ? 'Recovery' : stepName(step)}, ${formatLength(step.duration)}, ${powerText(step, ftp)}`;
}

export function CreatorChart({ profile, selection = null, ftp = null, mini = false, phone = false, onSelect, onEdit }: {
  profile: ReturnType<typeof creatorProfile>;
  selection?: Selection | null;
  ftp?: number | null;
  mini?: boolean;
  phone?: boolean;
  onSelect?: (selection: Selection | null) => void;
  onEdit?: (selection: Selection) => void;
}) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(1, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const { segments, brackets, duration } = profile;
  const height = mini ? 33 : phone ? 125 : 200;
  const rows = mini ? 0 : Math.max(0, ...brackets.map(({ path }) => path.length));
  const top = mini ? 2 : rows * 15 + 9;
  const base = height - (mini ? 1 : 18);
  const ceiling = Math.max(135, ...segments.map(({ step }) => Math.max(step.start, step.end) + 10));
  const x = (seconds: number) => duration ? (seconds / duration) * width : 0;
  const y = (power: number) => base - (power / ceiling) * (base - top);
  const selected = selectionId(selection);
  const timeStep = duration > 5400 ? 1200 : duration > 2400 ? 600 : 300;
  const tickEvery = timeStep * (width < 500 ? 2 : 1);
  const tickCount = Math.min(14, Math.floor(duration / tickEvery) + 1);
  const unique = [...new Map(segments.map((segment) => [selectionId(segment), segment])).values()];

  return <div className="creator-chart" ref={container}>
    <svg
      data-creator-chart={mini ? undefined : ''}
      viewBox={`0 0 ${width} ${height}`}
      height={height}
      role={mini ? undefined : 'group'}
      aria-hidden={mini || undefined}
      aria-roledescription={mini ? undefined : 'chart'}
      aria-label={mini ? undefined : `Workout profile, ${formatWorkoutTime(duration)}. Left and right arrows select blocks, up selects the repeat and Enter edits.`}
      tabIndex={!mini && duration ? 0 : undefined}
      onKeyDown={(event) => {
        if (!onSelect) return;
        let next: Selection | null | undefined;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          const current = unique.findIndex((segment) => selectionId(segment) === selected);
          const start = current < 0 && selection ? unique.findIndex((segment) => selectionId(segment).startsWith(`${selected}.`)) : current;
          const index = start < 0 ? 0 : start + (event.key === 'ArrowRight' ? 1 : -1);
          next = unique[Math.max(0, Math.min(unique.length - 1, index))];
        } else if (event.key === 'ArrowUp' && selection) {
          if (selection.recovery) next = { path: selection.path };
          else if (selection.path.length > 1) next = { path: selection.path.slice(0, -1) };
        } else if (event.key === 'ArrowDown' && selection) {
          const child = unique.find((segment) => selectionId(segment).startsWith(`${selected}.`));
          if (child) next = { path: child.path.slice(0, selection.path.length + 1) };
        } else if (event.key === 'Enter' && selection) {
          event.preventDefault();
          onEdit?.(selection);
        } else if (event.key === 'Escape') next = null;
        if (next !== undefined) {
          event.preventDefault();
          onSelect(next && { path: next.path, recovery: next.recovery });
        }
      }}
    >
      <defs>
        <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="2" height="5" fill="var(--text-muted)" opacity=".55" />
        </pattern>
      </defs>
      {duration && !mini ? <>
        <line x1="0" x2={width} y1={y(100)} y2={y(100)} stroke="var(--border-strong)" strokeDasharray="3 4" />
        <text x={width - 1} y={y(100) - 4} textAnchor="end">{ftp ? `FTP ${ftp} W` : '100% FTP'}</text>
      </> : null}
      {segments.map((segment, index) => {
        const { step, startSec, path, recovery } = segment;
        const segmentId = selectionId(segment);
        const on = !selected || selected === segmentId || segmentId.startsWith(`${selected}.`) || segmentId === `${selected}:rest`;
        const begin = x(startSec);
        const end = Math.max(begin + 0.35, x(startSec + step.duration) - 0.5);
        const free = step.type === 'free';
        const start = free ? 60 : step.start;
        const finish = free ? 60 : step.type === 'ramp' ? step.end : start;
        return <path
          key={index}
          className={mini ? undefined : 'creator-chart-block'}
          d={`M${begin} ${base}V${y(start)}L${end} ${y(finish)}V${base}Z`}
          fill={free ? `url(#${id})` : zoneColor((start + finish) / 2)}
          data-dim={on ? undefined : true}
          stroke={segmentId === selected ? 'var(--text)' : undefined}
          onClick={mini ? undefined : () => {
            if (phone && selected === segmentId) onEdit?.({ path, recovery });
            else onSelect?.({ path, recovery });
          }}
        >{mini ? null : <title>{segmentLabel(segment, ftp)}</title>}</path>;
      })}
      {!mini ? brackets.map((bracket, index) => {
        const start = x(bracket.start) + 1;
        const end = Math.max(start, x(bracket.end) - 1);
        const line = (bracket.path.length - 1) * 15 + 7;
        const middle = (start + end) / 2;
        return <g key={index} className="creator-bracket" data-selected={selected === selectionId(bracket)}
          onClick={() => onSelect?.({ path: bracket.path })}>
          <rect x={start} y={line - 7} width={end - start} height="14" fill="transparent" />
          <path d={`M${start} ${line + 5}V${line}H${end}V${line + 5}`} />
          {end - start > 32 ? <><rect x={middle - 14} y={line - 7} width="28" height="14" rx="3" fill="var(--raised)" />
            <text x={middle} y={line + 4} textAnchor="middle">{bracket.reps}×</text></> : null}
        </g>;
      }) : null}
      {!mini && duration ? Array.from({ length: tickCount }, (_, index) => {
        const time = index * tickEvery;
        return <text key={time} x={Math.min(width - 10, x(time))} y={height - 3}
          textAnchor={index ? 'middle' : 'start'}>{time / 60}′</text>;
      }) : null}
      {!duration ? <rect x="1" y="1" width={Math.max(0, width - 2)} height={height - 2} rx="8" fill="none" stroke="var(--border-strong)" strokeDasharray="4 4" /> : null}
    </svg>
    {!mini && !duration ? <p className="creator-empty-profile">Add a piece to see the workout profile.</p> : null}
  </div>;
}
