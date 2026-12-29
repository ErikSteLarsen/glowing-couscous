import { NextResponse, type NextRequest } from 'next/server';
import { wrongAccount } from '@/app/api/athlete/ride-drafts/account';
import { RIDE_DRAFT_ACCOUNT_HEADER } from '@/lib/ride/ride-draft';
import { getCurrentUser } from '@/lib/auth-session';
import { activityImportService } from '@/lib/activity-import-service';
import { getRequestTimeZone } from '@/lib/request-time-zone';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: 'Sign in to save your ride.' }, { status: 401 });

  // A ride tab opened before this check sends no account header, and must still be able to save.
  if (request.headers.has(RIDE_DRAFT_ACCOUNT_HEADER)) {
    const otherAccount = wrongAccount(request, user.id);
    if (otherAccount) return otherAccount;
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: 'Could not read this activity. Try again.' }, { status: 400 });
  }

  const result = await activityImportService.importForUser(user.id, input, { timeZone: await getRequestTimeZone() });
  return result.ok
    ? NextResponse.json(result, { status: 201 })
    : NextResponse.json({ error: result.error }, { status: result.status });
}
