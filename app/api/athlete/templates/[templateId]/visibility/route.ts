import { NextRequest, NextResponse } from 'next/server';

import { requireAthlete } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';

/** `{ public: true }` shares a training plan and the saved workouts in it; `false` makes only the plan private. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { user, error } = await requireAthlete();
    if (error) return error;
    const templateId = parsePositiveInteger((await params).templateId);
    if (templateId === null) return NextResponse.json({ error: 'Training plan not found.' }, { status: 404 });
    const body = await readJsonObject(request);
    if (!body.ok || typeof body.value.public !== 'boolean') return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await communityService.setPlanPublic(user.id, templateId, body.value.public);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, sharedWorkouts: result.sharedWorkouts });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not change who can see this training plan. Try again.' }, { status: 500 });
  }
}
