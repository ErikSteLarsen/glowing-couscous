import { NextRequest, NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { parsePositiveInteger, readJsonObject } from '@/lib/route-params';
import { startedWorkoutService } from '@/lib/started-workout-service';

/** Opens a saved workout to follow or ride, without planning it; body: `{ date: 'yyyy-MM-dd', nearby?: true }`, the rider's local day. `nearby` uses a copy planned within a week of it. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const id = parsePositiveInteger((await params).sessionId);
    const body = await readJsonObject(request);
    if (id === null || !body.ok) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });

    const result = await startedWorkoutService.start(user.id, { kind: 'workout', id }, body.value);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not open this workout. Try again.' }, { status: 500 });
  }
}
