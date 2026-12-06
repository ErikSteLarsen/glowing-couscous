import { formatDuration } from '@/lib/format-duration';
import { summarizeSegments, FREE_RIDE_TITLE, type RideRecording } from '@/lib/ride/recorder';

/**
 * The ride as its parts, in order and sized by time: free riding and each workout. Shows that one recording spans
 * them all, and which part is under way.
 */
export function RideSegmentStrip({ recording, className = '' }: { recording: Pick<RideRecording, 'segments' | 'timerSec' | 'status'>; className?: string }) {
  const segments = summarizeSegments(recording);
  const live = recording.status !== 'finished';
  return (
    <ol aria-label="Parts of this ride" className={`flex h-11 items-stretch gap-1 ${className}`}>
      {segments.map((segment, index) => {
        const current = live && index === segments.length - 1;
        const title = segment.kind === 'workout' ? segment.title : FREE_RIDE_TITLE;
        const tone = segment.kind === 'workout'
          ? 'border-[color-mix(in_srgb,var(--brand)_45%,transparent)] bg-[var(--brand-tint)]'
          : 'border-dashed border-[var(--border-strong)] bg-[var(--raised)]';
        return (
          <li
            key={`${segment.kind}-${segment.startSec}`}
            aria-current={current ? 'step' : undefined}
            title={`${title}, ${formatDuration(segment.durationSec)}`}
            className={`flex min-w-11 flex-col justify-center overflow-hidden rounded-lg border px-2.5 ${tone} ${current ? 'outline outline-2 -outline-offset-2 outline-[var(--brand)]' : ''}`}
            style={{ flex: `${Math.max(1, segment.durationSec)} 1 0` }}
          >
            <span className="truncate text-[13px] font-medium text-[var(--text)]">{title}</span>
            <span className="data truncate text-[11px] text-[var(--text-secondary)]">{formatDuration(segment.durationSec)}{current ? ' – now' : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}
