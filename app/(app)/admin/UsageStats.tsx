import { sectionHeadingClassName, Surface } from '@/components/ui';
import { getAdminUsageStats, MIN_USAGE_WORKOUT_MINUTES } from '@/lib/admin-usage-service';

const count = new Intl.NumberFormat('en');
const average = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat('en', { style: 'percent' });

function UsageMetric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <dt className="text-sm text-[var(--text-secondary)]">{label}</dt>
      <dd className="space-y-1">
        <div className="data text-[1.75rem] leading-none font-medium tracking-[-0.02em] text-[var(--text)]">{value}</div>
        {detail && <div className="text-xs text-[var(--text-muted)]">{detail}</div>}
      </dd>
    </div>
  );
}

export async function UsageStats({ timeZone }: { timeZone: string }) {
  const stats = await getAdminUsageStats({ timeZone });

  return (
    <Surface aria-labelledby="usage-heading" className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="usage-heading" className={sectionHeadingClassName}>App usage</h2>
        <p className="text-xs text-[var(--text-muted)]">Monday-start week · {timeZone}</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-sm font-medium text-[var(--text)]">Accounts</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
            <UsageMetric label="Registered accounts" value={count.format(stats.accounts)} />
            <UsageMetric label="Signed up this week" value={count.format(stats.signUpsThisWeek)} />
            <UsageMetric label="Signed in today" value={count.format(stats.signedInToday)} />
            <UsageMetric label="Signed in this week" value={count.format(stats.signedInThisWeek)} />
          </dl>
          <p className="max-w-prose text-xs leading-relaxed text-[var(--text-muted)]">
            Sign-in counts cover unique accounts since tracking began. Opening the app with an existing session doesn’t count as a sign-in.
          </p>
        </div>
        <div className="space-y-3 border-t border-[var(--border)] pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
          <h3 className="text-sm font-medium text-[var(--text)]">Completed sessions</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
            <UsageMetric label="Total saved" value={count.format(stats.completedSessions)} />
            <UsageMetric label="Completed this week" value={count.format(stats.completedThisWeek)} />
            <UsageMetric
              label="Accounts with a completion"
              value={count.format(stats.accountsWithSessions)}
              detail={stats.accountsWithSessionsShare === null ? undefined : `${percent.format(stats.accountsWithSessionsShare)} of accounts`}
            />
            <UsageMetric
              label="Average per account"
              value={stats.sessionsPerAccount === null ? '—' : average.format(stats.sessionsPerAccount)}
              detail="Includes accounts with zero sessions"
            />
          </dl>
          <p className="max-w-prose text-xs leading-relaxed text-[var(--text-muted)]">
            Counts saved completions of at least {MIN_USAGE_WORKOUT_MINUTES} minutes, including imported and manually logged activities.
          </p>
        </div>
      </div>
    </Surface>
  );
}
