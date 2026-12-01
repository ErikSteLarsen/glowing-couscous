import { NextRequest, NextResponse } from 'next/server';

import { requireAthlete } from '@/lib/api-auth';
import { athletePlannerService } from '@/lib/athlete-planner-service';
import { readJsonObject } from '@/lib/route-params';
import { openSessionUndo } from '@/lib/session-undo';

/** Undo for a removed workout; body: `{ undoToken }` from the removal response. */
export async function POST(request: NextRequest) {
  try {
    const { user, error } = await requireAthlete();
    if (error) return error;

    const body = await readJsonObject(request);
    if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    const snapshot = openSessionUndo(user.id, body.value.undoToken);
    if (!snapshot) return NextResponse.json({ error: 'It’s too late to undo this removal.' }, { status: 410 });

    const result = await athletePlannerService.restoreSession(user.id, snapshot);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ ok: true, sessionId: result.sessionId, date: result.date });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not restore this workout. Try again.' }, { status: 500 });
  }
}
