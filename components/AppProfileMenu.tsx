import Link from 'next/link';
import { Settings, ShieldCheck, UserRound } from 'lucide-react';
import { FeedbackDialog } from '@/components/FeedbackDialog';
import { SignOutButton } from '@/components/SignOutButton';
import { buttonFocusClassName } from '@/components/ui';
import { isProfileActionActive, profileActions } from '@/lib/app-navigation';

export type AppProfileUser = {
  name: string;
  email: string;
  isAdmin: boolean;
};

const actionIcons = { Profile: UserRound, Settings } as const;
const menuRowClassName = `flex min-h-11 items-center gap-3 rounded-lg px-2.5 text-sm transition-colors md:min-h-9 ${buttonFocusClassName}`;
const activeRowClassName = 'bg-[var(--nav-active)] text-[var(--text)] hover:bg-[var(--selection)]';
const inactiveRowClassName = 'text-[var(--nav-muted)] hover:bg-[var(--nav-active)] hover:text-[var(--text)]';

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : (parts[0]?.slice(0, 2) ?? '?');
  return letters.toUpperCase();
}

export function AppProfileMenu({
  user,
  pathname,
  onNavigate,
}: {
  user: AppProfileUser;
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="border-t border-[var(--nav-border)] pt-3">
      <div className="flex items-center gap-2.5 px-1.5 py-1.5">
        <span
          aria-hidden="true"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--raised)] text-[11px] font-semibold text-[var(--text)]"
        >
          {initialsFor(user.name)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm text-[var(--text)]">{user.name}</span>
          <span className="block truncate text-xs text-[var(--text-muted)]">{user.email}</span>
        </span>
      </div>
      <div className="mt-1 space-y-0.5">
        {profileActions.map((action) => {
          const isActive = isProfileActionActive(pathname, action);
          const Icon = actionIcons[action.label];

          return (
            <Link
              key={action.href}
              href={action.href}
              onClick={onNavigate}
              aria-current={isActive ? 'page' : undefined}
              className={`${menuRowClassName} ${isActive ? activeRowClassName : inactiveRowClassName}`}
            >
              <Icon aria-hidden="true" size={16} strokeWidth={1.5} className={`shrink-0 ${isActive ? 'text-[var(--nav-signal)]' : ''}`} />
              <span>{action.label}</span>
            </Link>
          );
        })}
        {user.isAdmin ? (
          <Link
            href="/admin"
            onClick={onNavigate}
            aria-current={pathname === '/admin' ? 'page' : undefined}
            className={`${menuRowClassName} ${pathname === '/admin' ? activeRowClassName : inactiveRowClassName}`}
          >
            <ShieldCheck aria-hidden="true" size={16} strokeWidth={1.5} className={`shrink-0 ${pathname === '/admin' ? 'text-[var(--nav-signal)]' : ''}`} />
            <span>Admin</span>
          </Link>
        ) : null}
        <FeedbackDialog className={`${menuRowClassName} w-full ${inactiveRowClassName}`} />
        <SignOutButton variant="menu" />
      </div>
    </div>
  );
}
