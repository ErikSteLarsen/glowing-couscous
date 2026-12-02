import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { athletePlannerService } from '@/lib/athlete-planner-service';
import { parsePositiveInteger } from '@/lib/route-params';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const { sessionId } = await params;
    const parsedSessionId = parsePositiveInteger(sessionId);
    if (parsedSessionId === null) return NextResponse.json({ error: 'Workout not found.' }, { status: 400 });
    const result = await athletePlannerService.deleteSession(user.id, parsedSessionId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, undoToken: result.undoToken });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not remove this workout. Try again.' }, { status: 500 });
  }
}
