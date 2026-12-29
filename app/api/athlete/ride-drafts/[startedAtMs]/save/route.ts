import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { athleteService } from '@/lib/athlete-service';
import { rideDraftService } from '@/lib/ride-draft-service';
import { logRideSaveFailure } from '@/lib/ride-save-log';
import { getRequestTimeZone } from '@/lib/request-time-zone';
import { wrongAccount } from '../../account';
import { parseStartedAtMs } from '../params';

export const maxDuration = 60;

/** Saves a ride kept online as an activity, without the device that recorded it. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ startedAtMs: string }> }) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const otherAccount = wrongAccount(request, user.id);
  if (otherAccount) return otherAccount;
  const startedAtMs = parseStartedAtMs((await params).startedAtMs);
  if (startedAtMs === null) return NextResponse.json({ error: 'This ride is no longer saved online.' }, { status: 404 });
  try {
    const result = await rideDraftService.save(user.id, startedAtMs, {
      timeZone: await getRequestTimeZone(),
      workoutOpen: async (sessionId) => (await athleteService.listRideSessionStates(user.id, [sessionId]))[0]?.status === 'planned',
    });
    return result.ok ? NextResponse.json(result, { status: 201 }) : NextResponse.json({ error: result.error }, { status: result.status });
  } catch (cause) {
    logRideSaveFailure(cause, { method: 'POST', routePath: '/api/athlete/ride-drafts/[startedAtMs]/save' });
    return NextResponse.json({ error: 'Tempo could not save this ride. Try again.' }, { status: 500 });
  }
}
