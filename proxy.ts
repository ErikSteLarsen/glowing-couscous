import NextAuth from 'next-auth';
import { authConfig } from '@/auth.config';
import { NextResponse } from 'next/server';
import { parseApplicationUserId } from '@/lib/auth-principal';
import { loginPathFor } from '@/lib/auth-callback';
import { isCrossOriginApiMutation } from '@/lib/auth-request';

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const user = req.auth?.user;
  const hasValidUser = parseApplicationUserId(user?.id) !== null;

  if (pathname.startsWith('/api/')) {
    if (isCrossOriginApiMutation(req)) {
      return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (!user || !hasValidUser) {
    if (pathname.startsWith('/athlete') || pathname === '/admin') {
      return NextResponse.redirect(new URL(loginPathFor(pathname + req.nextUrl.search), req.url));
    }
    return NextResponse.next();
  }

  if (pathname === '/') {
    return NextResponse.redirect(new URL('/athlete', req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
