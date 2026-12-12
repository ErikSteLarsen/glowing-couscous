'use client';

import { useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { Activity, Bike, ChartNoAxesColumnIncreasing } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { AppProfileMenu, type AppProfileUser } from '@/components/AppProfileMenu';
import { BrandMark } from '@/components/BrandMark';
import { buttonFocusClassName } from '@/components/ui';
import { getPrimaryNavigation, isFullScreenAthleteRoute, isNavigationItemActive } from '@/lib/app-navigation';
import { systemDarkQuery, themePreference, workspaceThemeChange, workspaceThemeKey } from '@/lib/workspace-theme';

type ThemePreference = ReturnType<typeof themePreference>;
let sessionPreference: ThemePreference = 'auto';

function subscribeToTheme(onChange: () => void) {
  const system = window.matchMedia(systemDarkQuery);
  system.addEventListener('change', onChange);
  window.addEventListener('storage', onChange);
  window.addEventListener(workspaceThemeChange, onChange);
  return () => {
    system.removeEventListener('change', onChange);
    window.removeEventListener('storage', onChange);
    window.removeEventListener(workspaceThemeChange, onChange);
  };
}

function getPreference(): ThemePreference {
  try { return themePreference(window.localStorage.getItem(workspaceThemeKey)); }
  catch { return sessionPreference; }
}

function getTheme() {
  const preference = getPreference();
  return preference === 'auto' ? window.matchMedia(systemDarkQuery).matches ? 'dark' : 'light' : preference;
}

function setPreference(preference: ThemePreference) {
  sessionPreference = preference;
  try { window.localStorage.setItem(workspaceThemeKey, preference); } catch { /* Keep this session's choice. */ }
  window.dispatchEvent(new Event(workspaceThemeChange));
}

const navigation = getPrimaryNavigation();
const icons = { Ride: Bike, Workouts: ChartNoAxesColumnIncreasing, Activities: Activity };

export function AppShell({ user, children }: { user: AppProfileUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const preference = useSyncExternalStore(subscribeToTheme, getPreference, () => 'auto' as const);
  const theme = useSyncExternalStore(subscribeToTheme, getTheme, () => null);

  useEffect(() => {
    if (theme) document.documentElement.dataset.workspaceTheme = theme;
  }, [theme]);

  if (isFullScreenAthleteRoute(pathname)) {
    return <div id="main" tabIndex={-1} className="ink-studio-app outline-none">{children}</div>;
  }

  return (
    <div className="ink-studio-app tempobuilder-shell min-h-dvh bg-[var(--background)] text-[var(--text-secondary)]">
      <a
        href="#main"
        onClick={(event) => {
          const main = document.getElementById('main');
          if (!main) return;
          event.preventDefault();
          main.focus({ preventScroll: true });
          main.scrollIntoView();
        }}
        className="sr-only z-50 rounded-lg bg-[var(--brand)] px-3 py-2 text-sm font-medium text-[var(--signal-ink)] focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <div className="app-chrome">
        <Link href="/athlete" aria-label="TempoBuilder home" className={`grid size-11 place-items-center rounded-lg ${buttonFocusClassName}`}>
          <BrandMark />
        </Link>
        <nav aria-label="Primary" className="app-navigation">
          {navigation.map((item) => {
            const Icon = icons[item.label];
            return (
              <Link key={item.href} href={item.href}
                aria-current={isNavigationItemActive(pathname, item, navigation) ? 'page' : undefined}
                className={`app-navigation__link ${buttonFocusClassName}`}
              >
                <Icon size={17} strokeWidth={1.65} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <AppProfileMenu key={pathname} user={user} pathname={pathname} theme={preference} onThemeChange={setPreference} />
      </div>
      <div id="main" tabIndex={-1} className="app-content min-w-0 outline-none">
        {children}
      </div>
    </div>
  );
}
