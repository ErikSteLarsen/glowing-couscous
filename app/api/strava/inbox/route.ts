import { NextResponse } from 'next/server';
import { getCurrentUser, hasAppRole } from '@/lib/auth-session';
import { stravaInboxService } from '@/lib/strava-inbox-service';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in to see your Strava activities.' }, { status: 401 });
  if (!hasAppRole(user)) return NextResponse.json({ error: 'Finish setting up your account first.' }, { status: 403 });
  let input: unknown;
  try { input = await request.json(); } catch { return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 }); }
  const body = input && typeof input === 'object' ? input as Record<string, unknown> : {};
  const { ids, action } = body;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100 || ids.some((id) => typeof id !== 'string' || !/^\d{1,20}$/.test(id)) ||
    (action !== 'discard' && action !== 'restore')) {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
  }
  try {
    return NextResponse.json(await stravaInboxService.reviewForUser(user.id, ids, action));
  } catch {
    return NextResponse.json({ error: 'Could not update this activity. Try again.' }, { status: 503 });
  }
}
