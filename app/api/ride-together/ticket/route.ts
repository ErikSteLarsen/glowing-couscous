import { NextRequest, NextResponse } from 'next/server';
import { wrongAccount } from '@/app/api/athlete/ride-drafts/account';
import { requireSignedInUser } from '@/lib/api-auth';
import { RIDE_DRAFT_ACCOUNT_HEADER } from '@/lib/ride/ride-draft';
import { rideTogetherService } from '@/lib/ride-together-service';
import { readJsonObject } from '@/lib/route-params';

/** A short-lived pass into a course's room. 403 when riding together is off: the ride then stops asking. */
export async function POST(request: NextRequest) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  // Older ride pages omit this header. A reconnect must not join as a different rider after sign-in.
  if (request.headers.has(RIDE_DRAFT_ACCOUNT_HEADER)) {
    const mismatch = wrongAccount(request, user.id);
    if (mismatch) return mismatch;
  }
  const body = await readJsonObject(request);
  const pass = body.ok ? await rideTogetherService.ticket(user.id, { id: body.value.course, revision: body.value.revision }) : null;
  return pass ? NextResponse.json(pass) : NextResponse.json({ error: 'Riding with others is off.' }, { status: 403 });
}
