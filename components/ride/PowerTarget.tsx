import { ArrowDown, ArrowUp, Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { wattZone } from '@/lib/power-zone';
import { powerLane, type PowerLane } from '@/lib/ride/power-target';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';

/** What the rider aims for: watts, or a target Tempo shows but cannot judge, such as a heart rate. */
export type RideTarget = { watts: number } | { text: string; unit: string | null };

const labelClass = 'flex items-baseline gap-1.5 whitespace-nowrap font-medium text-[var(--ride-label,var(--text-secondary))]';
const unitClass = 'text-[var(--ride-label,var(--text-muted))]';

/** One reading: its name and zone above, the number and unit on a baseline shared with the reading beside it. */
export function Reading({ label, zone = null, value, unit, labelSize, size, unitSize, color, slash = '', className = '' }: {
  label: string;
  zone?: ReturnType<typeof wattZone>;
  value: number | string | null;
  unit: string | null;
  labelSize: string;
  size: string;
  unitSize: string;
  color?: string;
  /** Classes of a slash that leads on to the reading beside it. */
  slash?: string;
  className?: string;
}) {
  const meta = zone ? getTempoZoneMeta(zone) : null;
  return (
    <>
      <dt className={`${labelClass} ${labelSize} ${className}`}>
        {label}
        {meta && <span className="font-semibold" style={{ color: meta.solid }}>{meta.label}</span>}
      </dt>
      <dd className={`flex items-baseline gap-1.5 whitespace-nowrap ${className}`}>
        <span className={`ride-numeral !leading-none ${size}`} style={{ color }}>{typeof value === 'number' ? Math.round(value) : value ?? '--'}</span>
        {unit && <span className={`${unitClass} ${unitSize}`}>{unit}</span>}
        {slash && <span aria-hidden="true" className={`mx-auto font-light text-[var(--text-muted)] ${slash}`}>/</span>}
      </dd>
    </>
  );
}

/**
 * Each view gives power its own room; the parts and their order stay the same. Live power is the largest figure,
 * the target beside it a little over half its size on the same baseline, with room for four digits in both.
 */
const forms = {
  course: {
    root: 'col-span-2 grid grid-cols-subgrid',
    readings: 'col-span-2 grid grid-flow-col grid-cols-subgrid grid-rows-[auto_auto] items-baseline',
    label: 'text-[11px] leading-3 @md:text-sm @md:leading-5', size: 'text-[1.625rem] @md:text-[4rem]', target: 'text-[0.9375rem] @md:text-[2.25rem]', text: 'text-[0.9375rem] @md:text-[2rem]', unit: 'text-[12px] leading-none @md:text-base @md:leading-6',
    slash: 'text-xl @md:text-[2.75rem]', foot: 'col-span-2', lane: 'mt-1 h-1.5 @md:mt-3.5 @md:mb-2.5 @md:h-3', status: '!hidden text-lg @md:!flex', solo: '', soloReadings: '',
  },
  rail: {
    root: 'min-w-0',
    readings: 'grid grid-flow-col grid-rows-[auto_auto] items-baseline gap-x-3 lg:grid-flow-row lg:grid-rows-none lg:gap-y-1',
    label: 'text-[12px] lg:text-[13px]', size: 'text-[2rem] lg:text-[34cqw]', target: 'text-lg lg:text-[20cqw]', text: 'text-lg lg:text-[15cqw]', unit: 'text-sm',
    slash: 'text-2xl lg:hidden', foot: '', lane: 'mt-2.5 mb-2 h-2 lg:mt-3.5 lg:h-3', status: 'text-sm lg:text-base', solo: '', soloReadings: '',
  },
  data: {
    root: 'row-span-3 grid grid-rows-subgrid',
    readings: 'row-span-2 grid grid-flow-col grid-rows-subgrid justify-center items-baseline gap-x-[clamp(0.5rem,1.4vw,1.75rem)]',
    label: 'self-end text-sm xl:text-base 2xl:text-lg', size: 'text-[clamp(3.25rem,min(8.4vw,17.5dvh),11rem)]', target: 'text-[clamp(1.875rem,min(4.9vw,10dvh),6.5rem)]',
    text: 'text-[clamp(1.5rem,3.4vw,4rem)]', unit: 'text-base xl:text-xl', slash: 'pl-1 text-[clamp(2.25rem,min(5.9vw,12.25dvh),7.75rem)]',
    foot: 'mx-auto w-full max-w-[34rem]', lane: 'mt-2 mb-3 h-3.5 xl:h-[18px]', status: 'justify-center text-xl xl:text-[1.75rem]',
    solo: '!text-[clamp(4rem,min(11vw,18dvh),16rem)]', soloReadings: 'justify-items-center',
  },
  phone: {
    root: '',
    readings: 'grid grid-flow-col grid-rows-[auto_auto] items-baseline justify-start gap-x-3 gap-y-1',
    label: 'text-[13px]', size: 'text-[clamp(3rem,16.5vw,4.5rem)]', target: 'text-[clamp(1.75rem,9.5vw,2.625rem)]', text: 'text-[1.75rem]', unit: 'text-sm',
    slash: 'text-[clamp(2.25rem,12vw,3.25rem)]', foot: '', lane: 'mt-3 mb-2 h-3', status: 'text-base', solo: '!text-[4.5rem]', soloReadings: '',
  },
} as const;

const marks = { on: Check, under: ArrowUp, over: ArrowDown };
const toneVar = { on: 'var(--ride-on)', under: 'var(--ride-under)', over: 'var(--ride-over)' };

function Lane({ lane, className }: { lane: PowerLane; className: string }) {
  const track = `relative rounded-full ${className}`;
  if (lane.kind === 'empty') return <div aria-hidden="true" className={`${track} bg-[var(--ride-lane)]`} />;
  const marker = (color: string) => (
    <span className="ride-lane-marker absolute -inset-y-1 w-1.5 -translate-x-1/2 rounded-full ring-2 ring-[var(--background)]" style={{ left: `${lane.at * 100}%`, background: color }} />
  );
  if (lane.kind === 'zone') {
    return (
      <div aria-hidden="true" className={`${track} flex gap-[3px]`}>
        {[1, 2, 3, 4, 5].map((zone) => (
          <span key={zone} className="flex-1 rounded-[3px] first:rounded-l-full last:rounded-r-full" style={{ background: getTempoZoneMeta(zone).solid, opacity: zone === lane.zone ? 1 : 0.25 }} />
        ))}
        {marker('var(--text)')}
      </div>
    );
  }
  const { tone, deltaWatts, from, to } = lane;
  return (
    <div
      role="meter" aria-label="Power versus target" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round((lane.at - 0.5) * 200)}
      aria-valuetext={tone === 'on' ? 'On target' : `${Math.abs(deltaWatts)} watts ${deltaWatts > 0 ? 'above' : 'below'} target`}
      className={`${track} bg-[var(--ride-lane)]`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 rounded-full border border-[var(--ride-on)] transition-colors duration-200"
        style={{ left: `${from * 100}%`, right: `${(1 - to) * 100}%`, background: tone === 'on' ? 'var(--ride-on)' : 'color-mix(in srgb, var(--ride-on) 22%, transparent)' }}
      />
      {marker(tone === 'on' ? 'var(--text)' : toneVar[tone])}
    </div>
  );
}

/**
 * Live power against its target, the same in every view. A marker slides along a lane whose green window is the target,
 * and one line says it in words. Without a watt target the lane shows the power zones instead.
 */
export function PowerTarget({ form, watts, target, ftpWatts, paused, missing = 'Waiting for power', aside, children }: {
  form: keyof typeof forms;
  /** Three-second power. */
  watts: number | null;
  target: RideTarget | null;
  ftpWatts: number | null;
  paused: boolean;
  /** What to say when there is no power to show. */
  missing?: ReactNode;
  /** A quiet figure beside the status. */
  aside?: ReactNode;
  /** Anything that belongs under the status. */
  children?: ReactNode;
}) {
  const style = forms[form];
  const targetWatts = target && 'watts' in target ? target.watts : null;
  const lane: PowerLane = paused ? { kind: 'empty' } : powerLane(watts, targetWatts, ftpWatts);
  const zone = paused ? null : wattZone(watts, ftpWatts);
  // Beside a target only the status is colored: a green zone must never pass for being on target.
  const color = watts === null || paused ? 'var(--text-muted)' : lane.kind === 'zone' ? getTempoZoneMeta(lane.zone).solid : undefined;
  let status: ReactNode = null, statusColor = 'var(--text-secondary)';
  if (paused) status = 'Paused';
  else if (watts === null) status = missing;
  else if (lane.kind === 'target') {
    const Mark = marks[lane.tone];
    statusColor = toneVar[lane.tone];
    status = <><Mark aria-hidden="true" className="size-[1.1em] shrink-0" strokeWidth={2.6} />{lane.tone === 'on' ? 'On target' : <span className="tabular-nums">{Math.abs(lane.deltaWatts)} W {lane.tone}</span>}</>;
  } else if (lane.kind === 'zone') {
    statusColor = getTempoZoneMeta(lane.zone).solid;
    status = `Zone ${lane.zone}`;
  }
  const shared = { labelSize: style.label, unitSize: style.unit };
  return (
    <div className={style.root}>
      <dl className={`tabular-nums ${style.readings} ${target ? '' : style.soloReadings}`}>
        <Reading {...shared} label="Power" zone={lane.kind === 'zone' ? null : zone} value={watts} unit={target ? null : 'W'} size={target ? style.size : `${style.size} ${style.solo}`} color={color} slash={target ? style.slash : ''} />
        {target && ('watts' in target
          ? <Reading {...shared} label="Target" zone={wattZone(target.watts, ftpWatts)} value={target.watts} unit="W" size={style.target} />
          : <Reading {...shared} label="Target" value={target.text} unit={target.unit} size={style.text} />)}
      </dl>
      <div className={style.foot}>
        {status !== null && <Lane lane={lane} className={style.lane} />}
        {status !== null && <p className={`flex min-h-[1.25em] items-center gap-1.5 font-semibold leading-tight ${style.status} ${watts === null ? '!text-sm !font-medium' : ''}`} style={{ color: statusColor }}>{status}{aside}</p>}
        {children}
      </div>
    </div>
  );
}
