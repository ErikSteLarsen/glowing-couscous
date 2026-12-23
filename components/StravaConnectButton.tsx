import Image from 'next/image';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';
import type { StravaPlaces } from '@/lib/strava-service';

export function StravaConnectButton({ href, className = '' }: { href: string; className?: string }) {
  return (
    <a href={href} className={`strava-connect-button ${buttonFocusClassName} ${className}`}>
      <Image src="/brand/strava/connect-orange.svg" alt="" width={237} height={48} className="strava-connect-light" unoptimized />
      <Image src="/brand/strava/connect-white.svg" alt="" width={237} height={48} className="strava-connect-dark" unoptimized />
      <span className="sr-only">Connect with Strava</span>
    </a>
  );
}

export function stravaIsFull({ taken, limit }: StravaPlaces) {
  return taken >= limit;
}

/** How many riders have connected Strava, shown wherever it can be connected. `connected`: this rider holds a place already. */
export function StravaPlacesCount({ places, connected = false, className = '' }: { places: StravaPlaces; connected?: boolean; className?: string }) {
  return (
    <div className={`text-[13px] leading-relaxed text-[var(--text-secondary)] ${className}`}>
      <p className="flex items-center gap-2">
        <Users aria-hidden="true" size={15} strokeWidth={1.8} className="shrink-0" />
        <span><strong className="data font-medium text-[var(--text)]">{places.taken} of {places.limit}</strong> riders have connected Strava</span>
      </p>
      {!connected && stravaIsFull(places) ? <p className="mt-1">Every place is taken. Strava limits how many Tempo riders can connect, so you can connect when a place opens.</p> : null}
    </div>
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
