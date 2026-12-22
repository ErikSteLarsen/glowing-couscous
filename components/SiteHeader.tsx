import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandMark, BrandName } from '@/components/BrandMark';

/** The header for pages outside the signed-in workspace. `/` opens Home for signed-in riders. */
export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="mx-auto flex w-full max-w-[1440px] items-center gap-2.5 px-6 pt-4 sm:px-10 sm:pt-6">
      <Link href="/" aria-label="Tempo home" className="inline-flex min-h-11 items-center gap-2.5 rounded-lg">
        <BrandMark />
        <BrandName />
      </Link>
      <span className="ml-auto">{children}</span>
    </header>
  );
}
