import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, hasAppRole } from '@/lib/auth-session';
import { stravaService, StravaConnectionConflictError } from '@/lib/strava-service';
import { safeStravaReturnPath } from '@/lib/strava-post';
import { desktopOAuthReturn, restoreDesktopCallback } from '@/lib/desktop-oauth';

const STATE_COOKIE = 'tempobuilder_strava_oauth_state';
const RETURN_COOKIE = 'tempobuilder_strava_return';
const IMPORT_PATH = '/athlete/import';

function redirectToImport(request: Request, result: string, returnTo: string | null = null) {
  const url = new URL(returnTo ?? IMPORT_PATH, request.url);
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

  const callback = restoreDesktopCallback(request, 'strava');
  if (!callback) return redirectToImport(request, 'error:state');
  const url = callback.nextUrl;
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code') ?? '';
  const cookieStore = await cookies();
  const cookieState = cookieStore.get(STATE_COOKIE)?.value ?? '';
  const returnTo = safeStravaReturnPath(cookieStore.get(RETURN_COOKIE)?.value);
  const user = await getCurrentUser();
  const responseState = `${state.split('.')[0] ?? ''}.${user?.id ?? ''}`;
  if (!user || !hasAppRole(user) || !cookieState || !matchesState(state, cookieState) || !matchesState(state, responseState)) {
    return redirectToImport(request, 'error:state');
  }
  if (url.searchParams.get('error') === 'access_denied') return redirectToImport(request, 'cancelled', returnTo);
  if (!code) return redirectToImport(request, 'error:authorization', returnTo);

  try {
    const scopes = url.searchParams.get('scope') ?? '';
    const connection = await stravaService.connectAccount(user.id, code, scopes);
    let syncFailed = false;
    try {
      await stravaService.syncRecentActivities(user.id);
    } catch {
      syncFailed = true;
    }
    if (syncFailed && !connection.previousProviderRevoked) return redirectToImport(request, 'connected:sync-revoke-error');
    if (syncFailed && !returnTo) return redirectToImport(request, 'connected:sync-error');
    if (!connection.previousProviderRevoked) return redirectToImport(request, 'connected:revoke-error');
    return redirectToImport(request, 'connected', returnTo);
  } catch (error) {
    if (error instanceof StravaConnectionConflictError) return redirectToImport(request, 'error:account-linked');
    return redirectToImport(request, 'error:connect', returnTo);
  }
}
