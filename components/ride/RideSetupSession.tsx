import type { ReactNode } from 'react';

/** What is about to be ridden, under the setup steps: a workout with its profile, or a free ride. */
export function RideSetupSession({ title, stats = [], note, children }: {
  title: string;
  stats?: { label: string; value: string }[];
  note: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section aria-label="This ride" className="px-1 text-[var(--text)]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <h2 className="min-w-0 text-xl font-medium tracking-[-0.015em] text-balance">{title}</h2>
        {stats.length > 0 && (
          <dl className="flex gap-6">
            {stats.map(({ label, value }) => (
              <div key={label} className="flex flex-col-reverse">
                <dt className="text-[11px] text-[var(--text-muted)]">{label}</dt>
                <dd className="ride-numeral !text-lg !leading-tight">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {children && <div className="mt-4">{children}</div>}
      {note ? <p className="mt-2 text-[13px] text-[var(--text-secondary)]">{note}</p> : null}
    </section>
  );
}
