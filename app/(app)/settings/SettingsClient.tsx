'use client';

import Link from 'next/link';
import { useInDesktopApp } from '@/components/RideAppLaunch';
import { Surface, buttonFocusClassName, compactSecondaryButtonClassName, sectionHeadingClassName } from '@/components/ui';

export function DesktopAppSettings() {
  const inDesktopApp = useInDesktopApp();
  return (
    <Surface>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className={sectionHeadingClassName}>TempoBuilder desktop app</h2>
          <p className="mt-1 text-[13px] leading-[1.5] text-[var(--text-secondary)]">
            {inDesktopApp
              ? 'You’re using it now. New versions are installed from the download page.'
              : 'All of TempoBuilder in its own window, with your Bluetooth trainer, on Windows, macOS or Linux.'}
          </p>
        </div>
        <Link href="/download" className={`${compactSecondaryButtonClassName} max-md:min-h-11`}>{inDesktopApp ? 'Update the app' : 'Get the app'}</Link>
      </div>
    </Surface>
  );
}

export function AboutSettings() {
  return (
    <details className="rounded-2xl border border-[var(--border)] px-5">
      <summary className={`min-h-11 cursor-pointer rounded-lg py-3 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text)] ${buttonFocusClassName}`}>
        About these settings
      </summary>
      <div className="space-y-2 pb-4 text-sm text-[var(--text-secondary)]">
        <p>TempoBuilder uses metric units for distance and speed.</p>
        <p>Email and push notifications are not available yet.</p>
      </div>
    </details>
  );
}
