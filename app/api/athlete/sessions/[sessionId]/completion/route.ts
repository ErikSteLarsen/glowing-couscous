import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { athleteCompletionService } from '@/lib/athlete-completion-service';
import { isJsonObject, parsePositiveInteger } from '@/lib/route-params';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const { sessionId } = await params;
    const parsedSessionId = parsePositiveInteger(sessionId);
    if (parsedSessionId === null) {
      return NextResponse.json({ error: 'Workout not found.' }, { status: 400 });
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    }
    if (!isJsonObject(body) || body.isDone !== true || body.via !== 'live') {
      return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    }

    const result = await athleteCompletionService.completeSession(user.id, parsedSessionId, {
      localDay: typeof body.localDay === 'string' ? body.localDay : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      sessionId: result.sessionId,
      completion: {
        isDone: result.isDone,
        notes: result.notes,
        completedAt: result.completedAt?.toISOString() ?? null,
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
  }
}
