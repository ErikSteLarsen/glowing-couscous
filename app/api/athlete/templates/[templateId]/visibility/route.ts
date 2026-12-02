import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';

/**
 * `{ public: true, shareWorkoutIds }` shares a training plan and the saved workouts in it the owner
 * confirmed; `{ public: false }` makes only the plan private.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const templateId = parsePositiveInteger((await params).templateId);
    if (templateId === null) return NextResponse.json({ error: 'Training plan not found.' }, { status: 404 });
    const body = await readJsonObject(request);
    const approved = body.ok ? body.value.shareWorkoutIds ?? [] : null;
    if (!body.ok || typeof body.value.public !== 'boolean' || !Array.isArray(approved) || approved.length > 70 || !approved.every(id => Number.isSafeInteger(id))) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await communityService.setPlanPublic(user.id, templateId, body.value.public, approved as number[]);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, sharedWorkouts: result.sharedWorkouts });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not change who can see this training plan. Try again.' }, { status: 500 });
  }
}
