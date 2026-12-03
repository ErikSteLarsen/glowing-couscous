import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-session';
import { StravaProviderError, stravaService } from '@/lib/strava-service';

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in to check Strava.' }, { status: 401 });

  try {
    const result = await stravaService.syncRecentActivities(user.id);
    return NextResponse.json(result);
  } catch (error) {
    const status = error instanceof StravaProviderError ? error.status : 502;
    return NextResponse.json({ error: error instanceof StravaProviderError ? error.message : 'Could not check Strava. Try again.' }, { status });
  }
}
