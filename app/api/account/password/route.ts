import { NextResponse } from 'next/server';
import { auth, unstable_update } from '@/auth';
import { parseSessionPrincipal } from '@/lib/auth-principal';
import { signSessionRotation } from '@/lib/auth-session-rotation';
import { accountCredentialsService } from '@/lib/account-credentials-service';
import { isJsonObject } from '@/lib/route-params';
import { readLimitedJson } from '../../_request-body';

const headers = { 'Cache-Control': 'no-store' };

export async function POST(request: Request) {
  // Cookie authentication alone is not a cross-site mutation authorization.
  if (request.headers.get('origin') !== new URL(request.url).origin) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 403, headers });
  const session = await auth();
  const user = parseSessionPrincipal(session?.user);
  const sessionVersion = session?.user.sessionVersion;
  if (!user || !Number.isSafeInteger(sessionVersion)) return NextResponse.json({ error: 'You were signed out. Sign in again.' }, { status: 401, headers });
  const body = await readLimitedJson(request, 4096);
  if (body.kind === 'too-large') return NextResponse.json({ error: 'That request is too large. Try again.' }, { status: 413, headers });
  if (body.kind !== 'ok' || !isJsonObject(body.value)) return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 400, headers });

  const result = await accountCredentialsService.changePassword(user.id, { sessionVersion: sessionVersion! }, body.value);
  if (!result.ok) return NextResponse.json(result, { status: result.status, headers });
  // Other sessions are now rejected; move this one to the new version so it stays signed in.
  await unstable_update({ sessionRotation: signSessionRotation({ userId: user.id, ...result.sessionVersion }) } as never);
  return NextResponse.json({ ok: true }, { headers });
}
