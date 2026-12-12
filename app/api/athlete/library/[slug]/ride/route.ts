import { NextResponse } from 'next/server';

import { requireSignedInUser } from '@/lib/api-auth';
import { startedWorkoutService } from '@/lib/started-workout-service';

/** Opens an independent workout copy to ride or follow. */
export async function POST(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { user, error } = await requireSignedInUser();
    if (error) return error;

    const { slug } = await params;

    const result = await startedWorkoutService.start(user.id, { kind: 'catalog', slug });
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Could not start the ride. Try again.' }, { status: 500 });
  }
}
