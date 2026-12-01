import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageShell, Surface, TopBar, buttonFocusClassName, getSegmentedChoiceClassName, switchTrackClassName } from '@/components/ui';
import { isAdminEmail } from '@/lib/admin';
import { getCurrentUser } from '@/lib/auth-session';
import { feedbackService, feedbackStatuses, isFeedbackStatus } from '@/lib/feedback-service';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { formatDateTimeInZone } from '@/lib/user-time';
import { FeedbackStatusControl } from './FeedbackStatusControl';
import { UsageStats } from './UsageStats';

export const metadata: Metadata = { title: 'Admin' };

const statusLabels = { NEW: 'New', TRIAGED: 'Triaged', RESOLVED: 'Resolved' } as const;

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ status?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (!user || !isAdminEmail(user.email)) notFound();
  const requested = (await searchParams).status;
  const status = isFeedbackStatus(requested) ? requested : 'NEW';
  const [{ items, totals }, timeZone] = await Promise.all([feedbackService.listForAdmin(status), getRequestTimeZone()]);

  return (
    <PageShell>
      <TopBar title="Admin" />
      <UsageStats timeZone={timeZone} />
      <section aria-labelledby="feedback-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="feedback-heading" className="text-base font-medium text-[var(--text)]">Feedback</h2>
          <nav aria-label="Feedback status" className={switchTrackClassName}>
            {feedbackStatuses.map((value) => (
              <Link
                key={value}
                href={value === 'NEW' ? '/admin' : `/admin?status=${value}`}
                aria-current={value === status ? 'page' : undefined}
                className={`${getSegmentedChoiceClassName(value === status, 'compact')} ${buttonFocusClassName}`}
              >
                {statusLabels[value]}<span className="data ml-1.5 text-[var(--text-muted)]">{totals[value]}</span>
              </Link>
            ))}
          </nav>
        </div>
        {items.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)]">No {statusLabels[status].toLowerCase()} feedback.</p>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id}>
                <Surface className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 text-[13px] text-[var(--text-muted)]">
                      <p className="truncate"><span className="text-[var(--text)]">{item.user.name ?? 'No name'}</span> · <a href={`mailto:${item.user.email}`} className="hover:text-[var(--text)] hover:underline">{item.user.email}</a></p>
                      <p className="data">{formatDateTimeInZone(item.createdAt, timeZone)}{item.pagePath ? <> · {item.pagePath}</> : null}</p>
                    </div>
                    <FeedbackStatusControl id={item.id} status={item.status} />
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text-secondary)]">{item.message}</p>
                </Surface>
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageShell>
  );
}
