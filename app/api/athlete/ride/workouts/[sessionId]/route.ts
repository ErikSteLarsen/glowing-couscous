import { NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { parsePositiveInteger } from '@/lib/route-params';
import { rideWorkoutService } from '@/lib/ride/ride-workout-service';

const UNAVAILABLE = {
  missing: 'This workout isn’t in your account anymore.',
  skipped: 'This workout is skipped. Plan it again on the workout page first.',
  completed: 'This workout already has a saved result.',
  'not-biking': 'Only bike workouts can be ridden on the trainer.',
} as const;

/** A bike workout's ERG plan, so the ride screen can start it without leaving the ride. */
export async function GET(_request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const sessionId = parsePositiveInteger((await params).sessionId);
    if (sessionId === null) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await rideWorkoutService.load(user.id, sessionId);
    if (!result.ok) return NextResponse.json({ error: UNAVAILABLE[result.reason] }, { status: result.reason === 'missing' ? 404 : 409 });
    return NextResponse.json({ workout: result.workout }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not open this workout. Try again.' }, { status: 500 });
  }
}
