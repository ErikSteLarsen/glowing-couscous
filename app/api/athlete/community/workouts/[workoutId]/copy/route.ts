import { NextRequest, NextResponse } from 'next/server';

import { requireAthlete } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger } from '@/lib/route-params';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ workoutId: string }> }) {
  try {
    const { user, error } = await requireAthlete();
    if (error) return error;
    const workoutId = parsePositiveInteger((await params).workoutId);
    if (workoutId === null) return NextResponse.json({ error: 'This workout is no longer shared.' }, { status: 404 });
    const result = await communityService.copyWorkout(user.id, workoutId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, workoutId: result.workoutId }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save a copy of this workout. Try again.' }, { status: 500 });
  }
}
