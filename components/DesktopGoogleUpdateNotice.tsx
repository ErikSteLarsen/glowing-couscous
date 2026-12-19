'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { desktopAppCannotFinishGoogleSignIn } from '@/lib/ride/launch';

const subscribeToNothing = () => () => undefined;

function readDesktopAppCannotFinishGoogle() {
  const desktop = window.tempoDesktop;
  return desktop?.isDesktop === true && desktopAppCannotFinishGoogleSignIn(desktop.version);
}

/** True inside a desktop app older than 0.5.0, where Google sign-in can't finish; false during server rendering. */
export function useDesktopAppCannotFinishGoogle(): boolean {
  return useSyncExternalStore(subscribeToNothing, readDesktopAppCannotFinishGoogle, () => false);
}

/** Shown in place of a Google button in a desktop app that is too old to finish Google sign-in. */
export function DesktopGoogleUpdateNotice({ alternative }: { alternative?: string }) {
  return (
    <p className="text-sm text-[var(--text-secondary)]" role="note">
      To use Google in the desktop app, update it first. <Link href="/download" className="text-[var(--brand)] underline underline-offset-4 hover:decoration-2">Get the newest version</Link>.
      {alternative ? ` ${alternative}` : ''}
    </p>
  );
}
