import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { rideTogetherService } from '@/lib/ride-together-service';
import { readJsonObject } from '@/lib/route-params';

/** A short-lived pass into a course's room. 403 when riding together is off: the ride then stops asking. */
export async function POST(request: NextRequest) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const body = await readJsonObject(request);
  const pass = body.ok ? await rideTogetherService.ticket(user.id, { id: body.value.course, revision: body.value.revision }) : null;
  return pass ? NextResponse.json(pass) : NextResponse.json({ error: 'Riding with others is off.' }, { status: 403 });
}
