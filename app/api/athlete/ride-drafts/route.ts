import { NextRequest, NextResponse } from 'next/server';
import { requireSignedInUser } from '@/lib/api-auth';
import { rideDraftService } from '@/lib/ride-draft-service';
import { parsePositiveInteger } from '@/lib/route-params';
import { wrongAccount } from './account';

const noStore = { 'Cache-Control': 'no-store' };

/** The signed-in athlete's rides in progress kept on the server; `origin=free` or a workout id narrows them to one ride page. */
export async function GET(request: NextRequest) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const otherAccount = wrongAccount(request, user.id);
  if (otherAccount) return otherAccount;
  const raw = request.nextUrl.searchParams.get('origin');
  let origin: number | null | undefined;
  if (raw === 'free') origin = null;
  else if (raw !== null) {
    origin = parsePositiveInteger(raw) ?? undefined;
    if (origin === undefined) return NextResponse.json({ error: 'Ride not found.' }, { status: 404, headers: noStore });
  }
  try {
    return NextResponse.json({ drafts: await rideDraftService.list(user.id, { origin }) }, { headers: noStore });
  } catch (cause) {
    console.error(cause);
    return NextResponse.json({ error: 'Could not load your rides. Try again.' }, { status: 500, headers: noStore });
  }
}
