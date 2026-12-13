import { NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { parsePositiveInteger } from '@/lib/route-params';
import { startedWorkoutService } from '@/lib/started-workout-service';

/** Opens an independent workout copy to ride or follow. */
export async function POST(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const id = parsePositiveInteger((await params).sessionId);
    if (id === null) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400 });

    const query = new URL(request.url).searchParams;
    const kind = query.get('source') === 'community' ? 'community' : query.get('replay') === '1' ? 'replay' : 'workout';
    const result = await startedWorkoutService.start(user.id, { kind, id });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not open this workout. Try again.' }, { status: 500 });
  }
}
