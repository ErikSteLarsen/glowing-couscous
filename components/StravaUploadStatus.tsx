import { Check, ExternalLink } from 'lucide-react';
import { ghostButtonClassName } from '@/components/ui';

/** The upload result stored by Tempo. */
export function StravaUploadStatus({ url, compact = false }: { url: string | null; compact?: boolean }) {
  if (!url) return <span className="text-[13px] text-[var(--text-secondary)]">Not uploaded to Strava</span>;

  if (compact) {
    return (
      <a href={url} target="_blank" rel="noreferrer" className="relative z-10 inline-flex min-h-6 items-center gap-1.5 rounded-sm text-[13px] font-medium text-[var(--text-secondary)] underline-offset-4 hover:underline focus-visible:underline">
        <Check aria-hidden="true" size={14} strokeWidth={1.8} className="text-[var(--status-success)]" />
        Posted to Strava
        <ExternalLink aria-hidden="true" size={12} strokeWidth={1.8} />
      </a>
    );
  }

  return (
    <p className="inline-flex min-h-10 flex-wrap items-center gap-x-1.5 text-sm text-[var(--text-secondary)]">
      <Check aria-hidden="true" size={16} strokeWidth={1.8} className="text-[var(--status-success)]" />
      Posted to Strava
      <a href={url} target="_blank" rel="noreferrer" className={`${ghostButtonClassName('compact')} -mr-1`}>
        <span className="underline underline-offset-2">View on Strava</span><ExternalLink aria-hidden="true" size={14} strokeWidth={1.8} />
      </a>
    </p>
  );
}
