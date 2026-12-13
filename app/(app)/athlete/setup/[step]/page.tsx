import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RideSetup } from '@/components/ride-setup/RideSetup';
import { accountService } from '@/lib/account-service';
import { getCurrentUser } from '@/lib/auth-session';
import { isSetupPage, setupSteps } from '@/lib/ride/setup-steps';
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
  return { title: setupSteps.find(({ id }) => id === step)?.title ?? 'Ride setup' };
}

export default async function RideSetupPage({ params, searchParams }: Props) {
  const [{ step }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  if (!user) redirect('/login');
  if (!isSetupPage(step)) notFound();
  const [account, strava] = await Promise.all([
    accountService.getAccount(user.id),
    stravaService.connectionForUser(user.id),
  ]);
  if (!account) redirect('/login');

  const result = typeof query.strava === 'string' ? query.strava : null;
  return <RideSetup step={step} profile={account.performanceProfile} revision={account.updatedAt.toISOString()}
    strava={strava} stravaResult={result} rampHref={rampTest ? `/athlete/library/${rampTest.slug}` : null} />;
}
