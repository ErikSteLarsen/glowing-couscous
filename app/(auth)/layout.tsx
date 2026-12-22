import Link from 'next/link';
import { AuthHeaderDownloadLink } from '@/components/AuthHeaderDownloadLink';
import { SiteHeader } from '@/components/SiteHeader';
import { RidgeField } from '@/components/welcome/RidgeField';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="welcome-shell flex min-h-dvh flex-col bg-[var(--background)] text-[var(--text)]">
      <RidgeField />
      <SiteHeader><AuthHeaderDownloadLink /></SiteHeader>
      <div id="main" className="flex-1">{children}</div>
      <footer className="flex justify-center px-6 pb-8 text-xs text-[var(--text-muted)]">
        <Link href="/privacy" className="inline-flex min-h-11 items-center rounded-sm underline underline-offset-4 hover:text-[var(--text)]">Privacy</Link>
      </footer>
    </div>
  );
}
