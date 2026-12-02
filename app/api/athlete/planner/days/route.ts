import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { athleteService } from '@/lib/athlete-service';

/** The athlete's own Calendar workouts between `start` and `end` (yyyy-MM-dd, at most 12 weeks). */
export async function GET(request: NextRequest) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const { searchParams } = request.nextUrl;
    const sessions = await athleteService.loadCalendarDaySessions(user.id, searchParams.get('start') ?? '', searchParams.get('end') ?? '');
    if (!sessions) return NextResponse.json({ error: 'Choose a valid range of days.' }, { status: 400 });
    return NextResponse.json({ sessions }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not load your Calendar.' }, { status: 500 });
  }
}
