import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';

/** `{ requestKey }` names one copy; retrying with the same key returns the first copy. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ workoutId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const workoutId = parsePositiveInteger((await params).workoutId);
    if (workoutId === null) return NextResponse.json({ error: 'This workout is no longer shared.' }, { status: 404 });
    const body = await readJsonObject(request);
    if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await communityService.copyWorkout(user.id, workoutId, body.value.requestKey);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, workoutId: result.workoutId }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save a copy of this workout. Try again.' }, { status: 500 });
  }
}
