import type { ComplianceState } from '@/lib/training-load';
import { complianceLabels } from '@/lib/training-load';

export const complianceColors: Record<ComplianceState, string> = {
  complete: 'var(--compliance-good)',
  partial: 'var(--compliance-partial)',
  off: 'var(--compliance-off)',
  missed: 'var(--status-missed)',
  planned: 'var(--border-strong)',
  unplanned: 'var(--text-muted)',
  'duration-only': 'var(--text-muted)',
  skipped: 'var(--text-muted)',
};

/** A small state dot with its meaning as text, so color is never the only signal. */
export function ComplianceMark({
  state,
  showLabel = false,
  className = '',
  recordedZone,
}: {
  state: ComplianceState;
  showLabel?: boolean;
  className?: string;
  recordedZone?: number | null;
}) {
  const hollow = state === 'planned';
  const color = recordedZone == null ? complianceColors[state] : `var(--color-zone-${recordedZone})`;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] ${className}`}>
      <span
        aria-hidden="true"
        className="inline-block size-2 shrink-0 rounded-full"
        style={hollow ? { boxShadow: `inset 0 0 0 1.5px ${color}` } : { background: color }}
      />
      <span className={showLabel ? '' : 'sr-only'}>{recordedZone == null ? complianceLabels[state] : 'Recorded'}</span>
    </span>
  );
}
