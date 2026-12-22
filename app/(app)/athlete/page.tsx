import type { Metadata } from 'next';
import { after } from 'next/server';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { RideHome } from '@/components/ride-home/RideHome';
import { athleteService } from '@/lib/athlete-service';
import { getCurrentUser } from '@/lib/auth-session';
import { ONBOARDING_PATH } from '@/lib/onboarding';
import { serverBluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { getRequestTimeZone } from '@/lib/request-time-zone';

export const metadata: Metadata = { title: 'Home' };

export default async function AthletePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const timeZone = await getRequestTimeZone();
  const dashboard = await athleteService.loadHomeDashboard(user.id, { timeZone });
  if (!dashboard) redirect('/login');
  if (dashboard.needsOnboarding) redirect(ONBOARDING_PATH);

  const { missingTraceIds } = dashboard;
  if (missingTraceIds.length) after(() => athleteService.fillActivityTraces(user.id, missingTraceIds));

  const serverBluetooth = serverBluetoothBlocker((await headers()).get('user-agent'));
  return <RideHome dashboard={dashboard} userId={user.id} serverBluetooth={serverBluetooth} />;
}
