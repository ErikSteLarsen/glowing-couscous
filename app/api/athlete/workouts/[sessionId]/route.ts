import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';
import { workoutLibraryService } from '@/lib/workout-library-service';

/** One saved workout with its blocks, for the editor; the list holds card summaries only. */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const { sessionId } = await params;
  const parsedSessionId = parsePositiveInteger(sessionId);
  const workout = parsedSessionId === null ? null : await workoutLibraryService.getForOwner(user.id, parsedSessionId);
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!workout) return NextResponse.json({ error: 'Workout not found.' }, { status: 404, headers });
  return NextResponse.json({ workout }, { headers });
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const { sessionId } = await params;
  const parsedSessionId = parsePositiveInteger(sessionId);
  if (parsedSessionId === null) return NextResponse.json({ error: 'Workout not found.' }, { status: 400 });
  const body = await readJsonObject(request);
  if (!body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });
  const result = await workoutLibraryService.saveForOwner(user.id, body.value, parsedSessionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json(result);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const { sessionId } = await params;
  const parsedSessionId = parsePositiveInteger(sessionId);
  if (parsedSessionId === null) return NextResponse.json({ error: 'Workout not found.' }, { status: 400 });
  const result = await workoutLibraryService.deleteForOwner(user.id, parsedSessionId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
