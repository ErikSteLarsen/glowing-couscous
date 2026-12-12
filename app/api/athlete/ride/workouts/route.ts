import { NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { rideWorkoutService } from '@/lib/ride/ride-workout-service';

/** Bike workouts the rider can start in the middle of a ride: from the rider’s saved workouts. */
export async function GET() {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const choices = await rideWorkoutService.listChoices(user.id);
    return NextResponse.json({ choices }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not load your workouts. Try again.' }, { status: 500 });
  }
}
