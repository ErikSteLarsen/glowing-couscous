import Link from 'next/link';
import { AuthHeaderDownloadLink } from '@/components/AuthHeaderDownloadLink';
import { BrandMark, BrandName } from '@/components/BrandMark';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="flex items-center gap-2.5 px-6 pt-6">
        <BrandMark />
        <BrandName />
        <span className="ml-auto"><AuthHeaderDownloadLink /></span>
      </header>
      <main id="main">{children}</main>
      <footer className="flex justify-center px-6 pb-8 text-xs text-[var(--text-muted)]">
        <Link href="/privacy" className="inline-flex min-h-11 items-center rounded-sm underline-offset-4 hover:text-[var(--text)] hover:underline">Privacy</Link>
      </footer>
    </div>
  );
}
