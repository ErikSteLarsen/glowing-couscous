// Next sends the root 404 with every route. If it renders next/link from a Server Component, athlete
// pages without a server-rendered Link of their own load Home's chunks to hydrate it. This boundary
// gives the 404 its own client reference. Keep the 404 free of other server-rendered links.
'use client';

import Link from 'next/link';

export function NotFoundHomeLink({ className }: { className: string }) {
  return <Link href="/" className={className}>Back to Home</Link>;
}
