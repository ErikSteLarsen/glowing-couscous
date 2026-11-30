import { NextRequest, NextResponse } from 'next/server';
import { handlers } from '@/auth';
import { desktopOAuthReturn, restoreDesktopCallback } from '@/lib/desktop-oauth';

export function GET(request: NextRequest) {
  const desktop = desktopOAuthReturn(request, 'google');
  if (desktop) return desktop;
  const callback = restoreDesktopCallback(request, 'google');
  return callback
    ? handlers.GET(callback)
    : NextResponse.redirect(new URL('/login?error=DesktopOAuthExpired', request.url));
}

export const { POST } = handlers;
