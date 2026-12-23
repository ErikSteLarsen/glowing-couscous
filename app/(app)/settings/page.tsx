import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageShell, Surface, TopBar, secondaryButtonClassName, sectionHeadingClassName } from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-session';
import { accountService } from '@/lib/account-service';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';
import { stravaService } from '@/lib/strava-service';
import { StravaConnectionSettings } from './StravaConnectionSettings';
import { AboutSettings, DesktopAppSettings } from './SettingsClient';
import { RidingOnlineSettings } from './RidingOnlineSettings';
import { suggestedAlias } from '@/components/ride/together/alias';
import { rideTogetherService } from '@/lib/ride-together-service';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage({ searchParams }: {
  searchParams: Promise<{ strava?: string | string[] }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const [account, strava, query, together] = await Promise.all([
    accountService.getAccount(user.id),
    stravaService.connectionForUser(user.id),
    searchParams,
    rideTogetherService.available ? rideTogetherService.getSettings(user.id) : null,
  ]);
  if (!account) redirect('/login');

  return (
    <PageShell>
      <TopBar title="Settings" description="Trainer, Strava and app preferences." />
      <div className="space-y-5">
        <StravaConnectionSettings
          connected={strava.connected}
          canConnect={strava.canConnect}
          athleteName={strava.athleteName}
          places={strava.places}
          oauthResult={typeof query.strava === 'string' ? query.strava : undefined}
        />
        {together && <RidingOnlineSettings settings={together} suggestedName={suggestedAlias(account.name)} />}
        <Surface className="space-y-3">
          <h2 className={sectionHeadingClassName}>Training</h2>
          <div className="flex flex-wrap gap-2">
            <Link href={`${FREE_RIDE_PATH}?from=home`} className={`${secondaryButtonClassName} max-md:min-h-11`}>Trainer setup</Link>
            <Link href="/profile#cycling" className={`${secondaryButtonClassName} max-md:min-h-11`}>FTP and zones</Link>
          </div>
        </Surface>
        <DesktopAppSettings />
        <AboutSettings />
      </div>
    </PageShell>
  );
}
