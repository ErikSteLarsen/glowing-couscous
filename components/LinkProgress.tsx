'use client';

import { useLinkStatus } from 'next/link';

/** The active Next link owns its progress hint, including cancellation on a second click. */
export function LinkProgress() {
  const { pending } = useLinkStatus();
  return (
    <>
      <i aria-hidden="true" className={`pointer-events-none absolute inset-x-3 bottom-1 h-0.5 rounded-full bg-current ${pending ? 'opacity-100 transition-opacity delay-150' : 'opacity-0'}`} />
      <i role="status" className="sr-only">{pending ? 'Loading…' : ''}</i>
    </>
  );
}
