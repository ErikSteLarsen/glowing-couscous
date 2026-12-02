import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';

/** `{ public: boolean }` shares a saved workout in Community or makes it private again. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const workoutId = parsePositiveInteger((await params).sessionId);
    if (workoutId === null) return NextResponse.json({ error: 'Workout not found.' }, { status: 404 });
    const body = await readJsonObject(request);
    if (!body.ok || typeof body.value.public !== 'boolean') return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await communityService.setWorkoutPublic(user.id, workoutId, body.value.public);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not change who can see this workout. Try again.' }, { status: 500 });
  }
}
