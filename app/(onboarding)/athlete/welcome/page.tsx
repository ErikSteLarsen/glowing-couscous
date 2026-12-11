import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { format } from 'date-fns';
import { TimeZoneSync } from '@/components/TimeZoneSync';
import { getCurrentUser } from '@/lib/auth-session';
import { getCalendarPeriodLabel } from '@/lib/calendar-navigation';
import { ONBOARDING_FTP, ONBOARDING_WORKOUT_SLUGS, onboardingDestination, onboardingWeek } from '@/lib/onboarding';
import { onboardingService } from '@/lib/onboarding-service';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { fromDayKey } from '@/lib/training-load';
import { todayInZone } from '@/lib/user-time';
import { workoutCatalog } from '@/lib/workout-catalog';
import { catalogWorkoutMetrics, expandCatalogItems } from '@/lib/workout-catalog/metrics';
import { findCatalogWorkout } from '@/lib/workout-catalog/query';
import { OnboardingFlow, type OnboardingDay, type OnboardingWorkout } from './OnboardingFlow';

export const metadata: Metadata = { title: 'Set up your first week' };

type Params = { searchParams: Promise<{ callbackUrl?: string | string[] }> };

/**
 * First-week onboarding for a new account. Accounts that finished or skipped it,
 * and every account that existed before it, go straight on.
 */
export default async function WelcomePage({ searchParams }: Params) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const { callbackUrl } = await searchParams;
  const destination = onboardingDestination(Array.isArray(callbackUrl) ? callbackUrl[0] : callbackUrl);
  const start = await onboardingService.getStart(user.id);
  if (!start) redirect(destination);

  const today = todayInZone(await getRequestTimeZone());
  const days: OnboardingDay[] = onboardingWeek(today).map((key) => {
    const date = fromDayKey(key);
    return { key, weekday: format(date, 'EEE'), label: format(date, 'EEEE d MMMM'), dayOfMonth: date.getDate(), past: key < today, today: key === today };
  });

  const workouts: OnboardingWorkout[] = ONBOARDING_WORKOUT_SLUGS.flatMap((slug) => {
    const workout = findCatalogWorkout(workoutCatalog, slug);
    if (!workout) return [];
    const metrics = catalogWorkoutMetrics(workout);
    return [{
      slug,
      name: workout.name,
      summary: workout.summary,
      durationSec: metrics.durationSec,
      averagePct: metrics.averagePct,
      tss: metrics.tss,
      steps: expandCatalogItems(workout.items).map(({ startSec, durationSec, startPct, endPct, kind }) => ({ startSec, durationSec, startPct, endPct, kind })),
    }];
  });

  const savedFtp = start.ftpWatts;
  return (
    <>
      <TimeZoneSync />
      <OnboardingFlow
        initialFtp={savedFtp === null ? ONBOARDING_FTP.initial : sliderFtp(savedFtp)}
        workouts={workouts}
        days={days}
        weekLabel={getCalendarPeriodLabel('week', today)}
        destination={destination}
      />
    </>
  );
}

/** A saved FTP on the slider's 5 W steps and range. */
function sliderFtp(watts: number) {
  const { min, max, step } = ONBOARDING_FTP;
  return Math.min(max, Math.max(min, Math.round(watts / step) * step));
}
