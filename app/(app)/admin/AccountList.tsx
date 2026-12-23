import { ChevronDown } from 'lucide-react';
import { buttonFocusClassName, sectionHeadingClassName, Surface } from '@/components/ui';
import { listAccountsForAdmin } from '@/lib/admin-usage-service';
import { formatDateTimeInZone } from '@/lib/user-time';

const columnsClassName = 'md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_10rem_10rem] md:gap-x-4';

export async function AccountList({ timeZone }: { timeZone: string }) {
  const { accounts, total } = await listAccountsForAdmin();

  return (
    <Surface aria-labelledby="accounts-heading">
      <details className="group">
        <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-lg [&::-webkit-details-marker]:hidden ${buttonFocusClassName}`}>
          <h2 id="accounts-heading" className={sectionHeadingClassName}>People</h2>
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--text-secondary)] group-hover:text-[var(--text)]">
            <span className="group-open:hidden">Show</span>
            <span className="hidden group-open:inline">Hide</span>
            <ChevronDown aria-hidden="true" size={16} className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
          </span>
        </summary>
        <p className="pt-2 pb-4 text-xs text-[var(--text-muted)]">
          {accounts.length < total ? `Latest ${accounts.length} of ${total} accounts` : 'Latest sign-in first'}
        </p>
        <div aria-hidden="true" className={`hidden pb-2 text-xs text-[var(--text-muted)] ${columnsClassName}`}>
          <span>Name</span><span>Email</span><span>Last sign-in</span><span>Joined</span>
        </div>
        <ul className="max-h-[28rem] divide-y divide-[var(--border)] overflow-y-auto border-t border-[var(--border)]" tabIndex={0} aria-labelledby="accounts-heading">
          {accounts.map((account) => (
            <li key={account.id} className={`space-y-1 py-3 text-[13px] text-[var(--text-muted)] md:space-y-0 ${columnsClassName}`}>
              <p className="truncate text-[var(--text)]">{account.name || 'No name'}</p>
              <p className="truncate"><a href={`mailto:${account.email}`} className="underline underline-offset-4 hover:text-[var(--text)]">{account.email}</a></p>
              <p><span className="md:sr-only">Last sign-in </span>{account.lastSignInAt ? <span className="data">{formatDateTimeInZone(account.lastSignInAt, timeZone)}</span> : 'Not recorded'}</p>
              <p><span className="md:sr-only">Joined </span><span className="data">{formatDateTimeInZone(account.createdAt, timeZone)}</span></p>
            </li>
          ))}
        </ul>
      </details>
    </Surface>
  );
}
