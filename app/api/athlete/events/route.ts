import { NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { athleteEventService } from '@/lib/athlete-event-service';

export async function POST(request: Request) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Enter valid event details.' }, { status: 400 }); }
  const result = await athleteEventService.create(user.id, body && typeof body === 'object' ? body : {});
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ event: result.value }, { status: 201 });
}
