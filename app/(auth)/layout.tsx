import Link from 'next/link';
import { AuthHeaderDownloadLink } from '@/components/AuthHeaderDownloadLink';
import { BrandMark, BrandName } from '@/components/BrandMark';
import { RidgeField } from '@/components/welcome/RidgeField';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="welcome-shell flex min-h-dvh flex-col bg-[var(--background)] text-[var(--text)]">
      <RidgeField />
      <header className="mx-auto flex w-full max-w-[1440px] items-center gap-2.5 px-6 pt-4 sm:px-10 sm:pt-6">
        <Link href="/" aria-label="TempoBuilder home" className="inline-flex min-h-11 items-center gap-2.5 rounded-lg">
          <BrandMark />
          <BrandName />
        </Link>
        <span className="ml-auto"><AuthHeaderDownloadLink /></span>
      </header>
      <div id="main" className="flex-1">{children}</div>
      <footer className="flex justify-center px-6 pb-8 text-xs text-[var(--text-muted)]">
        <Link href="/privacy" className="inline-flex min-h-11 items-center rounded-sm underline-offset-4 hover:text-[var(--text)] hover:underline">Privacy</Link>
      </footer>
    </div>
  );
}
