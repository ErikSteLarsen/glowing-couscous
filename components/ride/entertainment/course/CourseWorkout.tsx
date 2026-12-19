import { PowerValue } from '@/components/PowerValue';
import { formatClock, formatDurationExact } from '@/lib/format-duration';
import type { EntertainmentRide } from '../types';

export function CourseWorkout({ block, ftp }: { block: NonNullable<EntertainmentRide['workout']>; ftp: number | null }) {
  const displayTarget = (value: number | string) => typeof value === 'number'
    ? <><PowerValue watts={value} ftp={ftp} /> W</>
    : value;
  const { number, count, label, leftSec, progress, color, target, next } = block;
  return (
    <section aria-label="Course workout" className="min-w-0 max-w-[17rem] flex-1 rounded-lg bg-[rgb(11_15_21/0.72)] px-3 py-2 text-[var(--text)] tabular-nums">
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wider text-[#d8e1ea]">
        <span className="shrink-0"><span className="hidden @[22rem]:inline">Block </span> {number} / {count}</span>
        {target !== null && <span className="truncate text-xs normal-case tracking-normal text-white">{displayTarget(target)}</span>}
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2">
        <h3 className="truncate text-sm font-medium @md:text-base">{label}</h3>
        <span className="ride-numeral shrink-0 text-xl @[32rem]:text-[1.75rem]">{formatClock(leftSec)}<span className="sr-only"> left</span></span>
      </div>
      <div className="my-2 h-[3px] overflow-hidden rounded-full bg-white/20" aria-hidden="true">
        <div className="h-full rounded-full" style={{ width: `${Math.min(1, Math.max(0, progress)) * 100}%`, backgroundColor: color }} />
      </div>
      <div className="flex items-baseline gap-1.5 text-xs text-[#d8e1ea]">
        <span className="text-[10px] font-medium uppercase tracking-wider">Next</span>
        <span className="min-w-0 truncate text-white">{next?.label ?? 'Free ride'}</span>
        {next && <span className="ml-auto hidden shrink-0 @md:inline">{formatDurationExact(next.durationSec)}</span>}
        {next?.target != null && <span className="ml-auto max-w-[48%] truncate @md:ml-0 @md:border-l @md:border-white/30 @md:pl-2">{displayTarget(next.target)}</span>}
      </div>
    </section>
  );
}
