import { NextRequest, NextResponse } from 'next/server';
import { readLimitedJson } from '@/app/api/_request-body';
import { requireSignedInUser } from '@/lib/api-auth';
import { rideDraftService } from '@/lib/ride-draft-service';
import { logRideSaveFailure } from '@/lib/ride-save-log';
import { RIDE_DRAFT_MAX_BYTES, decodeRows, parseRideDraftWrite } from '@/lib/ride/ride-draft';
import { wrongAccount } from '../account';
import { parseNonNegativeInteger, parseStartedAtMs } from './params';

type Context = { params: Promise<{ startedAtMs: string }> };
const noStore = { 'Cache-Control': 'no-store' };
const notFound = () => NextResponse.json({ error: 'This ride is no longer saved online.' }, { status: 404, headers: noStore });

/** Appends the newest recorded seconds of a ride in progress. Answers with how many seconds the server holds. */
export async function PUT(request: NextRequest, { params }: Context) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const otherAccount = wrongAccount(request, user.id);
  if (otherAccount) return otherAccount;
  const startedAtMs = parseStartedAtMs((await params).startedAtMs);
  if (startedAtMs === null) return notFound();
  const body = await readLimitedJson(request, RIDE_DRAFT_MAX_BYTES);
  if (body.kind === 'too-large') return NextResponse.json({ error: 'This ride copy is too large.' }, { status: 413, headers: noStore });
  const parsed = body.kind === 'ok' ? parseRideDraftWrite(body.value, startedAtMs) : null;
  if (!parsed?.ok || !decodeRows(parsed.value.rows, parsed.value.fromSec)) {
    return NextResponse.json({ error: parsed?.ok === false ? parsed.error : 'This ride copy could not be read.' }, { status: 400, headers: noStore });
  }
  try {
    const result = await rideDraftService.append(user.id, startedAtMs, parsed.value);
    if (result.ok) return NextResponse.json(result.ack, { headers: noStore });
    if (result.status === 409) return NextResponse.json({ ...result.ack, reason: result.reason }, { status: 409, headers: noStore });
    if (result.status === 410) return NextResponse.json({ reason: result.reason }, { status: 410, headers: noStore });
    return NextResponse.json({ reason: result.reason, error: result.error }, { status: result.status, headers: noStore });
  } catch (cause) {
    logRideSaveFailure(cause, { method: 'PUT', routePath: '/api/athlete/ride-drafts/[startedAtMs]' });
    return NextResponse.json({ error: 'Could not keep this ride online. It is still recorded on this device.' }, { status: 500, headers: noStore });
  }
}

/** The whole recording, to continue or save it on this device. */
export async function GET(request: NextRequest, { params }: Context) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const otherAccount = wrongAccount(request, user.id);
  if (otherAccount) return otherAccount;
  const startedAtMs = parseStartedAtMs((await params).startedAtMs);
  if (startedAtMs === null) return notFound();
  try {
    const loaded = await rideDraftService.load(user.id, startedAtMs);
    return loaded ? NextResponse.json(loaded, { headers: noStore }) : notFound();
  } catch (cause) {
    console.error(cause);
    return NextResponse.json({ error: 'Could not load this ride. Try again.' }, { status: 500, headers: noStore });
  }
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const { user, error } = await requireSignedInUser();
  if (error) return error;
  const otherAccount = wrongAccount(request, user.id);
  if (otherAccount) return otherAccount;
  const startedAtMs = parseStartedAtMs((await params).startedAtMs);
  if (startedAtMs === null) return notFound();
  try {
    // `upTo`: a device discards its own copy of that length, and a copy continued on another device stays.
    const upTo = request.nextUrl.searchParams.get('upTo');
    const upToSec = upTo === null ? undefined : parseNonNegativeInteger(upTo);
    if (upToSec === null) return notFound();
    const outcome = await rideDraftService.remove(user.id, startedAtMs, { upToSec });
    return outcome === 'discarded'
      ? new NextResponse(null, { status: 204, headers: noStore })
      : NextResponse.json({ reason: 'continued' }, { status: 409, headers: noStore });
  } catch (cause) {
    logRideSaveFailure(cause, { method: 'DELETE', routePath: '/api/athlete/ride-drafts/[startedAtMs]' });
    return NextResponse.json({ error: 'Could not discard this ride. Try again.' }, { status: 500, headers: noStore });
  }
}
