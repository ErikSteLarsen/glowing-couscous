'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Download } from 'lucide-react';
import { buttonFocusClassName, compactSecondaryButtonClassName } from '@/components/ui';
import { detectRideOs, macArchitectureFromHints, rideAppLink, configuredRideDownloadBase, rideDownloadChoices, rideInstallHints, RIDE_APP_LAUNCH_TIMEOUT_MS, type MacArchitecture, type RideOs } from '@/lib/ride/launch';

type UserAgentData = {
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>;
};

export function getRideOs(): RideOs {
  const nav: Navigator & { userAgentData?: UserAgentData } = navigator;
  return detectRideOs({
    platform: nav.userAgentData?.platform ?? nav.platform,
    userAgent: nav.userAgent,
    maxTouchPoints: nav.maxTouchPoints,
  });
}

const subscribeToNothing = () => () => undefined;

/** The visitor's OS after hydration; null during server rendering and the first client render. */
export function useRideOs(): RideOs | null {
  return useSyncExternalStore(subscribeToNothing, getRideOs, () => null);
}

function isInDesktopApp(): boolean {
  return window.tempoDesktop?.isDesktop === true;
}

/** True inside the Tempo desktop app; false during server rendering. */
export function useInDesktopApp(): boolean {
  return useSyncExternalStore(subscribeToNothing, isInDesktopApp, () => false);
}

/** True in a browser on a computer the desktop app has an installer for; false during server rendering. */
export function useCanInstallDesktopApp(): boolean {
  const os = useRideOs();
  const inDesktopApp = useInDesktopApp();
  return !inDesktopApp && os !== null && os !== 'other';
}

/** Link to the public download page; opens a new tab so an in-progress workout stays put. */
export function GetDesktopAppLink({ children = 'Get the desktop app', className = 'text-[var(--brand)] underline underline-offset-4 hover:decoration-2' }: { children?: ReactNode; className?: string }) {
  return (
    <Link href="/download" target="_blank" rel="noopener" className={className}>
      {children}<span className="sr-only"> (opens in a new tab)</span>
    </Link>
  );
}

/**
 * The Mac chip, where the browser reports it (Chromium's `userAgentData`).
 * Safari and Firefox return null, so Apple silicon stays first and Intel is offered beside it.
 */
export function useMacArchitecture(os: RideOs | null): MacArchitecture | null {
  const [architecture, setArchitecture] = useState<MacArchitecture | null>(null);
  useEffect(() => {
    if (os !== 'macos') return;
    const data = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
    if (!data?.getHighEntropyValues) return;
    let active = true;
    data.getHighEntropyValues(['architecture'])
      .then((hints) => { if (active) setArchitecture(macArchitectureFromHints(hints)); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [os]);
  return os === 'macos' ? architecture : null;
}

type LaunchState = 'idle' | 'opening' | 'attempted';

export function useRideAppLaunch() {
  const [state, setState] = useState<LaunchState>('idle');
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanupRef.current?.(), []);

  function launch(ridePath: string) {
    cleanupRef.current?.();
    setState('opening');
    const onVisibility = () => { if (document.visibilityState === 'hidden') finish(); };
    const timer = window.setTimeout(finish, RIDE_APP_LAUNCH_TIMEOUT_MS);

    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener('blur', finish);
      window.removeEventListener('pagehide', finish);
      document.removeEventListener('visibilitychange', onVisibility);
      cleanupRef.current = null;
    }

    function finish() {
      cleanup();
      setState('attempted');
    }

    window.addEventListener('blur', finish);
    window.addEventListener('pagehide', finish);
    document.addEventListener('visibilitychange', onVisibility);
    cleanupRef.current = cleanup;
    try {
      window.location.href = rideAppLink(new URL(ridePath, window.location.origin).href);
    } catch {
      finish();
    }
  }

  function reset() {
    cleanupRef.current?.();
    setState('idle');
  }

  return { state, launch, reset };
}

export function RideAppInstallHelp({ os, onRetry }: { os: RideOs; onRetry: () => void }) {
  const architecture = useMacArchitecture(os);
  const { recommended: primary, others } = rideDownloadChoices(os, configuredRideDownloadBase(), architecture);

  return (
    <div className="space-y-3 border-t border-[var(--border)] pt-4 text-sm text-[var(--text-secondary)]">
      <p role="status" className="font-medium text-[var(--text)]">The desktop app may not have opened</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={compactSecondaryButtonClassName} onClick={onRetry}>Try opening the desktop app again</button>
        {primary.map((download) => (
          <a key={download.id} href={download.url} className={compactSecondaryButtonClassName}>
            <Download aria-hidden="true" size={14} strokeWidth={1.7} />{download.label}
          </a>
        ))}
      </div>
      <details>
        <summary className={`cursor-pointer rounded hover:text-[var(--text)] ${buttonFocusClassName}`}>Install help and other systems</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          {rideInstallHints(os).map((hint) => <li key={hint}>{hint}</li>)}
        </ul>
        <ul className="mt-2 space-y-1">
          {others.map((download) => (
            <li key={download.id}><a href={download.url} className="text-[var(--brand)] underline underline-offset-4 hover:decoration-2">{download.label}</a></li>
          ))}
        </ul>
        <p className="mt-2"><GetDesktopAppLink>All downloads and install steps</GetDesktopAppLink></p>
      </details>
    </div>
  );
}
