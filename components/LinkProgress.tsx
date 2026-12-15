'use client';

import { useLinkStatus } from 'next/link';

/** Tells screen readers the clicked link is loading; sighted users just see the page arrive. */
export function LinkProgress() {
  const { pending } = useLinkStatus();
  return <i role="status" className="sr-only">{pending ? 'Loading…' : ''}</i>;
}
