import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';

/** `{ requestKey }` names one copy; retrying with the same key returns the first copy. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;
    const templateId = parsePositiveInteger((await params).templateId);
    if (templateId === null) return NextResponse.json({ error: 'This training plan is no longer shared.' }, { status: 404 });
    const body = await readJsonObject(request);
    if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const result = await communityService.copyPlan(user.id, templateId, body.value.requestKey);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, templateId: result.templateId, copiedWorkouts: result.copiedWorkouts }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save a copy of this training plan. Try again.' }, { status: 500 });
  }
}
