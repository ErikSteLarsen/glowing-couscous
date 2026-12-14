import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth-session';
import { ONBOARDING_FTP, onboardingDestination } from '@/lib/onboarding';
import { onboardingService } from '@/lib/onboarding-service';
import { workoutCatalog } from '@/lib/workout-catalog';
import { catalogWorkoutMetrics, expandCatalogItems } from '@/lib/workout-catalog/metrics';
import { findCatalogWorkout } from '@/lib/workout-catalog/query';
import { OnboardingFlow } from './OnboardingFlow';

export const metadata: Metadata = { title: 'Set up your trainer' };

type Params = { searchParams: Promise<{ callbackUrl?: string | string[] }> };

/**
 * Onboarding for a new account. Accounts that finished or skipped it,
 * and every account that existed before it, go straight on.
 */
export default async function WelcomePage({ searchParams }: Params) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { callbackUrl } = await searchParams;
  const destination = onboardingDestination(Array.isArray(callbackUrl) ? callbackUrl[0] : callbackUrl);
  const start = await onboardingService.getStart(user.id);
  if (!start) redirect(destination);

  const sample = findCatalogWorkout(workoutCatalog, 'thread-the-reed');
  const workout = sample ? {
    slug: sample.slug,
    name: sample.name,
    durationSec: catalogWorkoutMetrics(sample).durationSec,
    steps: expandCatalogItems(sample.items),
  } : null;

  const savedFtp = start.ftpWatts;
  return (
    <OnboardingFlow
      initialFtp={savedFtp === null ? ONBOARDING_FTP.initial : sliderFtp(savedFtp)}
      workout={workout}
      destination={destination}
    />
  );
}

/** A saved FTP on the slider's 5 W steps and range. */
function sliderFtp(watts: number) {
  const { min, max, step } = ONBOARDING_FTP;
  return Math.min(max, Math.max(min, Math.round(watts / step) * step));
}
