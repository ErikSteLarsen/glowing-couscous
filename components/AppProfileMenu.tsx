'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, Settings, ShieldCheck, Shirt, UserRound } from 'lucide-react';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover';
import { FeedbackDialog } from '@/components/FeedbackDialog';
import { useCanInstallDesktopApp } from '@/components/RideAppLaunch';
import { SignOutButton } from '@/components/SignOutButton';
import { buttonFocusClassName } from '@/components/ui';
import { isProfileActionActive, profileActions } from '@/lib/app-navigation';
import type { themePreference } from '@/lib/workspace-theme';

export type AppProfileUser = { name: string; email: string; isAdmin: boolean };

const actionIcons = { Profile: UserRound, Settings, 'Customize rider and bike': Shirt } as const;
const menuRow = `flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-sm control-hover:bg-[var(--nav-active)] ${buttonFocusClassName}`;
const activeRow = 'bg-[var(--nav-active)] text-[var(--nav-signal)]';
const themes = [{ value: 'light', label: 'Light' }, { value: 'auto', label: 'Auto' }, { value: 'dark', label: 'Dark' }] as const;
function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? `${parts[0][0]}${parts.at(-1)?.[0]}` : (parts[0]?.slice(0, 2) ?? '?')).toUpperCase();
}

export function AppProfileMenu({ user, pathname, theme, onThemeChange }: {
  user: AppProfileUser;
  pathname: string;
  theme: ReturnType<typeof themePreference>;
  onThemeChange: (theme: ReturnType<typeof themePreference>) => void;
}) {
  const [open, setOpen] = useState(false);
  const canInstallDesktopApp = useCanInstallDesktopApp();

  return (
    <div className="app-avatar">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger aria-label="Account menu" className={`group grid size-11 place-items-center rounded-full ${buttonFocusClassName}`}>
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-full border border-[var(--border)] bg-[var(--raised)] text-xs font-semibold text-[var(--text)] transition-colors group-hover:border-[var(--border-strong)] group-aria-expanded:border-[var(--brand)]">
            {initialsFor(user.name)}
          </span>
        </PopoverTrigger>
        <PopoverContent side="bottom" align="end" sideOffset={12} collisionPadding={10} className="z-50 m-0 max-h-[calc(100dvh-var(--app-top-bar)-12px)] w-[min(18rem,calc(100vw-1.25rem))] overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--nav-surface)] p-1.5 text-[var(--nav-text)] shadow-[var(--shadow-overlay)]">
          <div className="border-b border-[var(--nav-border)] px-2.5 py-2.5">
            <PopoverTitle className="break-words text-sm font-semibold">{user.name}</PopoverTitle>
            <p className="break-words text-xs text-[var(--text-muted)]">{user.email}</p>
          </div>
          <div className="py-1">
            {profileActions.map((action) => {
              const active = isProfileActionActive(pathname, action);
              const Icon = actionIcons[action.label];
              return (
                <Link key={action.href} href={action.href} onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined} className={`${menuRow} ${active ? activeRow : ''}`}>
                  <Icon aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" />
                  <span className="flex-1 py-1.5">
                    {action.label}
                    {'hint' in action && <span className="block text-xs text-[var(--text-muted)]">{action.hint}</span>}
                  </span>
                </Link>
              );
            })}
          </div>
          <div className="border-t border-[var(--nav-border)] py-1">
            {canInstallDesktopApp ? (
              <Link href="/download" onClick={() => setOpen(false)} className={menuRow}>
                <Download aria-hidden="true" size={16} strokeWidth={1.5} className="shrink-0" /> Download the desktop app
              </Link>
            ) : null}
            <FeedbackDialog className={`${menuRow} w-full`} />
            {user.isAdmin ? (
              <Link href="/admin" onClick={() => setOpen(false)} aria-current={pathname === '/admin' ? 'page' : undefined}
                className={`${menuRow} ${pathname === '/admin' ? activeRow : ''}`}>
                <ShieldCheck aria-hidden="true" size={16} strokeWidth={1.5} /> Admin
              </Link>
            ) : null}
          </div>
          <div role="group" aria-label="Theme" className="flex items-center justify-between gap-2 border-y border-[var(--nav-border)] px-2.5 py-2 text-sm">
            <span aria-hidden="true">Theme</span>
            <div className="flex rounded-lg border border-[var(--nav-border)] p-0.5">
              {themes.map(({ value, label }) => (
                <button key={value} type="button" aria-pressed={theme === value} onClick={() => onThemeChange(value)}
                  className={`min-h-11 rounded-md px-2 text-xs border border-transparent aria-pressed:border-[var(--brand)] aria-pressed:bg-[var(--brand-tint)] control-hover:bg-[var(--nav-active)] aria-pressed:text-[var(--nav-signal)] ${buttonFocusClassName}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="pt-1"><SignOutButton variant="menu" /></div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
