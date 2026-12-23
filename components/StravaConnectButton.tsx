import Image from 'next/image';
import Link from 'next/link';
import { buttonFocusClassName } from '@/components/ui';

export function StravaConnectButton({ href, className = '' }: { href: string; className?: string }) {
  return (
    <a href={href} className={`strava-connect-button ${buttonFocusClassName} ${className}`}>
      <Image src="/brand/strava/connect-orange.svg" alt="" width={237} height={48} className="strava-connect-light" unoptimized />
      <Image src="/brand/strava/connect-white.svg" alt="" width={237} height={48} className="strava-connect-dark" unoptimized />
      <span className="sr-only">Connect with Strava</span>
    </a>
  );
}

export function StravaPrivacyNote() {
  return (
    <p className="w-full text-[13px] leading-relaxed text-[var(--text-secondary)]">
      Tempo only uploads the rides you choose. It never reads your Strava activities.{' '}
      <Link href="/privacy#strava" className="underline underline-offset-2">How Tempo handles Strava</Link>
    </p>
  );
}
