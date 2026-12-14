import { NextResponse, type NextRequest } from 'next/server';
import { RIDE_DRAFT_ACCOUNT_HEADER, fromAccountPage } from '@/lib/ride/ride-draft';

/**
 * Refuses a request from a page that belongs to another account than the one signed in now: a ride page left open
 * across a sign-out and sign-in must not write its ride into, or restore a ride from, the other account.
 */
export function wrongAccount(request: NextRequest, userId: number): NextResponse | null {
  if (fromAccountPage(request.headers.get(RIDE_DRAFT_ACCOUNT_HEADER), userId)) return null;
  return NextResponse.json(
    { reason: 'account', error: 'This page belongs to another account. Reload it to continue.' },
    { status: 403, headers: { 'Cache-Control': 'no-store' } },
  );
}
