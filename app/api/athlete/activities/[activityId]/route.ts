import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { athleteManualActivityService } from '@/lib/athlete-manual-activity-service';
import { activityImportService } from '@/lib/activity-import-service';
import { isJsonObject, parsePositiveInteger } from '@/lib/route-params';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ activityId: string }> },
) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const { activityId } = await params;
    const parsedActivityId = parsePositiveInteger(activityId);
    if (parsedActivityId === null) return NextResponse.json({ error: 'Activity not found.' }, { status: 400 });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
    }
    if (!isJsonObject(body)) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });

    const result = await athleteManualActivityService.correct(user.id, parsedActivityId, body);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

    return NextResponse.json({
      ok: true,
      activityId: result.activityId,
      sessionId: result.sessionId,
      completedAt: result.completedAt.toISOString(),
      updatedAt: result.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not save your changes. Try again.' }, { status: 500 });
  }
}

/** Deletes an imported, Ride-recorded or hand-logged activity; a matched planned workout goes back to its earlier status. */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ activityId: string }> },
) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;

  const parsedActivityId = parsePositiveInteger((await params).activityId);
  if (parsedActivityId === null) return NextResponse.json({ error: 'Activity not found.' }, { status: 404 });

  const result = await activityImportService.deleteActivityForUser(user.id, parsedActivityId);
  return result.ok
    ? NextResponse.json(result)
    : NextResponse.json({ error: result.error }, { status: result.status });
}
