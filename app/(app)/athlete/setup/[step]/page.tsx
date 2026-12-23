import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { RideSetup } from '@/components/ride-setup/RideSetup';
import { accountService } from '@/lib/account-service';
import { getCurrentUser } from '@/lib/auth-session';
import { serverBluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { isSetupPage, setupFlow } from '@/lib/ride/setup-steps';
import { suggestedAlias } from '@/components/ride/together/alias';
import { rideTogetherService } from '@/lib/ride-together-service';
import { TOGETHER_OFF } from '@/lib/ride-together/settings';
import { stravaService } from '@/lib/strava-service';
import { workoutCatalog } from '@/lib/workout-catalog';
import { findCatalogWorkout } from '@/lib/workout-catalog/query';

type Props = {
  params: Promise<{ step: string }>;
  searchParams: Promise<{ strava?: string | string[] }>;
};

const rampTest = findCatalogWorkout(workoutCatalog, 'step-ramp-test');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { step } = await params;
  return { title: setupFlow(true).find(({ id }) => id === step)?.title ?? 'Ride setup' };
}

export default async function RideSetupPage({ params, searchParams }: Props) {
  const [{ step }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (!user) redirect('/login');
  const online = rideTogetherService.available;
  if (!isSetupPage(step, online)) notFound();
  const [account, strava, requestHeaders, settings] = await Promise.all([
    accountService.getAccount(user.id),
    stravaService.connectionForUser(user.id),
    headers(),
    online ? rideTogetherService.getSettings(user.id) : null,
  ]);
  if (!account) redirect('/login');

  const result = typeof query.strava === 'string' ? query.strava : null;
  // The service answers with this one object until the rider has saved a choice.
  const together = settings && { settings, chosen: settings !== TOGETHER_OFF, suggestedName: suggestedAlias(account.name) };
  return <RideSetup together={together} step={step} profile={account.performanceProfile} revision={account.updatedAt.toISOString()}
    strava={strava} stravaResult={result} serverBluetooth={serverBluetoothBlocker(requestHeaders.get('user-agent'))} rampHref={rampTest ? `/athlete/library/${rampTest.slug}` : null} />;
}
