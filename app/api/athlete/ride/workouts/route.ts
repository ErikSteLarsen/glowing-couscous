import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { parseCalendarDay } from '@/lib/calendar-navigation';
import { rideWorkoutService } from '@/lib/ride/ride-workout-service';

/** Bike workouts the rider can start in the middle of a ride: planned for `day` (the rider's local day), then saved ones. */
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const day = parseCalendarDay(request.nextUrl.searchParams.get('day'));
    if (!day) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const choices = await rideWorkoutService.listChoices(user.id, day);
    return NextResponse.json({ choices }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not load your workouts. Try again.' }, { status: 500 });
  }
}
