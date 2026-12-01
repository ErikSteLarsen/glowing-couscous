import { NextRequest, NextResponse } from 'next/server';

import { requireAthlete } from '@/lib/api-auth';
import { athletePlannerService } from '@/lib/athlete-planner-service';
import { parsePositiveInteger } from '@/lib/route-params';
import { sealSessionUndo } from '@/lib/session-undo';

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { user, error } = await requireAthlete();
    if (error) return error;

    const { sessionId } = await params;
    const parsedSessionId = parsePositiveInteger(sessionId);
    if (parsedSessionId === null) return NextResponse.json({ error: 'Workout not found.' }, { status: 400 });
    const result = await athletePlannerService.deleteSession(user.id, parsedSessionId);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, undoToken: sealSessionUndo(user.id, result.snapshot) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not remove this workout. Try again.' }, { status: 500 });
  }
}
