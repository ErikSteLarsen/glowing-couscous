import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-session';
import { stravaService, StravaConnectionConflictError, StravaFullError } from '@/lib/strava-service';
import { safeStravaOAuthReturn, stravaOAuthDestination } from '@/lib/strava-post';
import { desktopOAuthReturn, restoreDesktopCallback } from '@/lib/desktop-oauth';

const STATE_COOKIE = 'tempo_strava_oauth_state';
const RETURN_COOKIE = 'tempo_strava_return';

function redirectAfterConnect(request: Request, result: string, returnTo: string | null = null) {
  const url = new URL(stravaOAuthDestination(returnTo, result), request.url);
  url.searchParams.set('strava', result);
  const response = NextResponse.redirect(url);
  for (const name of [STATE_COOKIE, RETURN_COOKIE]) {
    response.cookies.set(name, '', {
      httpOnly: true,
      secure: new URL(request.url).protocol === 'https:',
      sameSite: 'lax',
      path: '/api/strava/callback',
      maxAge: 0,
    });
  }
  return response;
}

function matchesState(received: string, expected: string) {
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  const desktop = desktopOAuthReturn(request, 'strava');
  if (desktop) return desktop;

  const cookieStore = await cookies();
  const returnTo = safeStravaOAuthReturn(cookieStore.get(RETURN_COOKIE)?.value);
  const invalidState = () => redirectAfterConnect(request, 'error:state', returnTo === 'setup' ? returnTo : null);
  const callback = restoreDesktopCallback(request, 'strava');
  if (!callback) return invalidState();
  const url = callback.nextUrl;
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code') ?? '';
  const cookieState = cookieStore.get(STATE_COOKIE)?.value ?? '';
  const user = await getCurrentUser();
  const responseState = `${state.split('.')[0] ?? ''}.${user?.id ?? ''}`;
  if (!user || !cookieState || !matchesState(state, cookieState) || !matchesState(state, responseState)) {
    return invalidState();
  }
  if (url.searchParams.get('error') === 'access_denied') return redirectAfterConnect(request, 'cancelled', returnTo);
  if (!code) return redirectAfterConnect(request, 'error:authorization', returnTo);

  try {
    const scopes = url.searchParams.get('scope') ?? '';
    const connection = await stravaService.connectAccount(user.id, code, scopes);
    if (!connection.previousProviderRevoked) return redirectAfterConnect(request, 'connected:revoke-error', returnTo === 'setup' ? returnTo : null);
    return redirectAfterConnect(request, 'connected', returnTo);
  } catch (error) {
    if (error instanceof StravaConnectionConflictError) return redirectAfterConnect(request, 'error:account-linked', returnTo === 'setup' ? returnTo : null);
    if (error instanceof StravaFullError) return redirectAfterConnect(request, 'error:full', returnTo === 'setup' ? returnTo : null);
    return redirectAfterConnect(request, 'error:connect', returnTo);
  }
}
