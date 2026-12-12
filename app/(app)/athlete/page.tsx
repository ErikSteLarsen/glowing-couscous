import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { format, getISOWeek } from 'date-fns';
import { Bike, Play } from 'lucide-react';
import { HomeMotion } from '@/components/HomeMotion';
import { RecentHomeActivity } from '@/components/RecentHomeActivity';
import {
  PageShell,
  primaryButtonClassName, secondaryButtonClassName,
  TopBar,
} from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-session';
import { accountService } from '@/lib/account-service';
import { HomeTrainingSetup } from '@/components/HomeTrainingSetup';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { parsePrefsJson } from '@/lib/overview-preferences';
import { parseTrainingSports } from '@/lib/training-setup';
import { athleteService } from '@/lib/athlete-service';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';
import { ONBOARDING_PATH } from '@/lib/onboarding';
import { fromDayKey } from '@/lib/day-key';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { hourInZone } from '@/lib/user-time';

export const metadata: Metadata = { title: 'Home' };

function greetingFor(hour: number) {
  if (hour < 5) return 'Good evening';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default async function AthletePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const timeZone = await getRequestTimeZone();
  const [dashboard, account] = await Promise.all([
    athleteService.loadHomeDashboard(user.id, { timeZone }),
    accountService.getAccount(user.id),
  ]);
  if (!dashboard || !account) redirect('/login');
  if (dashboard.needsOnboarding) redirect(ONBOARDING_PATH);

  const today = fromDayKey(dashboard.todayKey);
  const firstName = dashboard.athlete.name.split(' ')[0] || dashboard.athlete.name;
  return (
    <PageShell size="wall" className="home-overview">
      <HomeMotion />
      <TopBar
        eyebrow={`${format(today, 'EEEE\u00A0d\u00A0MMMM')}\u00A0– Week\u00A0${getISOWeek(today)}`}
        title={`${greetingFor(hourInZone(timeZone))}, ${firstName}`}
        actions={
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <Link href={`${FREE_RIDE_PATH}?from=home`} className={`${secondaryButtonClassName} max-sm:flex-1 max-md:min-h-11`}>
              <Bike aria-hidden="true" size={16} strokeWidth={1.8} />
              Free ride
            </Link>
            <Link href="/athlete/workouts" className={`${primaryButtonClassName} home-primary max-sm:flex-1 max-md:min-h-11`}>
              <Play aria-hidden="true" size={15} strokeWidth={1.8} fill="currentColor" />
              Start workout
            </Link>
          </div>
        }
      />
      <HomeTrainingSetup
        profile={account.performanceProfile}
        sports={parseTrainingSports(parsePrefsJson(account.prefsJson).trainingSports)}
      />
      <UnsavedRidesNotice userId={user.id} />

      <RecentHomeActivity activities={dashboard.recentActivities} ftpWatts={account.performanceProfile.cycling.ftpWatts} />
    </PageShell>
  );
}
