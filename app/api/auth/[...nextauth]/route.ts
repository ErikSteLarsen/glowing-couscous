import { NextRequest, NextResponse } from 'next/server';
import { handlers } from '@/auth';
import { desktopOAuthReturn, restoreDesktopCallback } from '@/lib/desktop-oauth';
import { readLimitedBody } from '../../_request-body';

export function GET(request: NextRequest) {
  const desktop = desktopOAuthReturn(request, 'google');
  if (desktop) return desktop;
  const callback = restoreDesktopCallback(request, 'google');
  return callback
    ? handlers.GET(callback)
    : NextResponse.redirect(new URL('/login?error=DesktopOAuthExpired', request.url));
}

export async function POST(request: NextRequest) {
  const body = await readLimitedBody(request, 16_384);
  if (body.kind !== 'ok') {
    return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: body.kind === 'too-large' ? 413 : 400 });
  }
  return handlers.POST(new NextRequest(request.url, { method: 'POST', headers: request.headers, body: body.bytes }));
}
