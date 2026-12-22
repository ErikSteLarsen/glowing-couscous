import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth-session';
import { loginPathFor } from '@/lib/auth-callback';
import { accountService } from '@/lib/account-service';
import { resolveStartedBackTarget } from '@/lib/app-navigation';
import { FREE_RIDE_PATH } from '@/lib/ride/launch';
import { RideClient } from '../[sessionId]/RideClient';

export const metadata: Metadata = { title: 'Free ride' };

/** A ride without a workout. The rider can start a workout from it, and go back to free riding, in one recording. */
export default async function FreeRidePage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect(loginPathFor(FREE_RIDE_PATH));
  const account = await accountService.getAccount(user.id, { includeLook: true });
  const profile = account?.performanceProfile;
  return (
    <RideClient
      userId={user.id}
      riderLook={account?.riderLook}
      workout={null}
      ftpWatts={profile?.cycling.ftpWatts ?? null}
      back={resolveStartedBackTarget(from)}
      linkOrigin={{ from: from ?? null }}
      heartRateMaxBpm={profile?.heartRateMaxBpm ?? null}
    />
  );
}
