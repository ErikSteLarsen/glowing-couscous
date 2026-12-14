'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

/**
 * Whether the computer can sleep during a ride or timed workout.
 * - `desktop`: the desktop app blocks system and display sleep, minimized or not.
 * - `screen`: the browser holds a screen wake lock. Browsers drop it whenever the tab is hidden or minimized.
 * - `at-risk`: no lock right now (unsupported, refused, or just lost while the tab was hidden).
 * - `off`: nothing is running.
 */
export type StayAwakeState = 'off' | 'desktop' | 'screen' | 'at-risk';

/** How long the hint stays up after the rider returns to a tab that was hidden mid-ride. */
const RETURN_HINT_MS = 20_000;

/**
 * Keeps the computer awake while `active`: through the desktop app when it can, else a screen wake lock that is taken
 * again whenever the browser releases it and the page is visible. Released when `active` ends or the page leaves.
 */
export function useStayAwake(active: boolean): StayAwakeState {
  const support = useSyncExternalStore(subscribeToNothing, stayAwakeSupport, () => 'none' as const);
  // Set when the browser's lock was refused or lost, and for a while after the rider returns to a hidden tab.
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (!active) return;
    const desktop = window.tempoDesktop;
    if (desktop?.setRideAwake) {
      desktop.setRideAwake(true);
      return () => desktop.setRideAwake?.(false);
    }
    if (!('wakeLock' in navigator)) return;

    let lock: WakeLockSentinel | null = null;
    let requesting = false;
    let cancelled = false;
    let returnHint: ReturnType<typeof setTimeout> | undefined;
    const holding = () => lock !== null && !lock.released;
    const settle = () => {
      if (!cancelled && returnHint === undefined) setLost(!holding());
    };
    const acquire = () => {
      if (cancelled || requesting || holding() || document.visibilityState !== 'visible') return;
      requesting = true;
      navigator.wakeLock.request('screen').then((sentinel) => {
        if (cancelled) {
          void sentinel.release().catch(() => undefined);
          return;
        }
        lock = sentinel;
        // The browser releases the lock on its own (tab hidden, battery saver); take it back when it can.
        sentinel.addEventListener('release', () => {
          if (lock === sentinel) lock = null;
          settle();
          if (document.visibilityState === 'visible') queueMicrotask(acquire);
        }, { once: true });
      }).catch(() => undefined).finally(() => {
        requesting = false;
        settle();
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        // Hidden mid-ride, the computer may sleep; say so when the rider comes back.
        clearTimeout(returnHint);
        returnHint = undefined;
        setLost(true);
        return;
      }
      if (returnHint === undefined) {
        returnHint = setTimeout(() => {
          returnHint = undefined;
          settle();
        }, RETURN_HINT_MS);
      }
      acquire();
    };
    acquire();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      clearTimeout(returnHint);
      document.removeEventListener('visibilitychange', onVisibility);
      void lock?.release().catch(() => undefined);
      lock = null;
      setLost(false);
    };
  }, [active]);

  if (!active) return 'off';
  if (support === 'desktop') return 'desktop';
  return support === 'none' || lost ? 'at-risk' : 'screen';
}

const subscribeToNothing = () => () => undefined;

function stayAwakeSupport(): 'desktop' | 'screen' | 'none' {
  if (window.tempoDesktop?.setRideAwake) return 'desktop';
  return 'wakeLock' in navigator ? 'screen' : 'none';
}

export const STAY_AWAKE_HINT = 'Keep this tab visible so your computer stays awake, or use the desktop app.';

/** A one-line note when the computer may sleep mid-ride. Renders nothing otherwise. */
export function StayAwakeHint({ state, className = '' }: { state: StayAwakeState; className?: string }) {
  if (state !== 'at-risk') return null;
  return <p role="status" className={`text-[12px] text-[var(--text-secondary)] ${className}`}>{STAY_AWAKE_HINT}</p>;
}
