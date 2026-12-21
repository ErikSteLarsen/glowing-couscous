import type { ReactNode } from 'react';

const TONE_CLASS = {
  info: 'border-[var(--border-strong)] bg-[var(--raised)]',
  warning: 'border-[var(--status-warning-border)] bg-[color-mix(in_srgb,var(--status-warning)_12%,var(--surface))]',
} as const;

/** One message beside the ride buttons. The ride views show the most important one and never a strip under the header. */
export function RideNotice({ tone = 'info', urgent = false, action, children }: {
  tone?: keyof typeof TONE_CLASS;
  urgent?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`ride-notice flex min-h-11 max-w-xl flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-1.5 text-[13px] leading-snug text-[var(--text)] ${TONE_CLASS[tone]}`}>
      <p role={urgent ? 'alert' : 'status'} className="min-w-0 flex-1 basis-48">{children}</p>
      {action}
    </div>
  );
}
