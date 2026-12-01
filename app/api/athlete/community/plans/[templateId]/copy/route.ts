import { NextRequest, NextResponse } from 'next/server';

import { requireAthlete } from '@/lib/api-auth';
import { communityService } from '@/lib/community-service';
import { parsePositiveInteger } from '@/lib/route-params';

export async function POST(_request: NextRequest, { params }: { params: Promise<{ templateId: string }> }) {
  try {
    const { user, error } = await requireAthlete();
    if (error) return error;
    const templateId = parsePositiveInteger((await params).templateId);
    if (templateId === null) return NextResponse.json({ error: 'This training plan is no longer shared.' }, { status: 404 });
    const result = await communityService.copyPlan(user.id, templateId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, templateId: result.templateId, copiedWorkouts: result.copiedWorkouts }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save a copy of this training plan. Try again.' }, { status: 500 });
  }
}
