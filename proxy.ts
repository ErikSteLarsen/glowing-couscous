import NextAuth from 'next-auth';
import { authConfig } from '@/auth.config';
import { NextResponse } from 'next/server';
import { parseApplicationUserId } from '@/lib/auth-principal';
import { loginPathFor } from '@/lib/auth-callback';
import { isCrossOriginApiMutation } from '@/lib/auth-request';
import { loadValidSessionIdentity } from '@/lib/auth-session-identity';

const { auth } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token }) {
      // Existing coach cookies can outlive the database migration.
      if (token.role !== 'COACH') return token;
      const user = await loadValidSessionIdentity(token.userId, token.sessionVersion);
      return user?.role === 'ATHLETE' ? { ...token, role: user.role } : null;
    },
  },
});

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const user = req.auth?.user;
  const hasValidUser = parseApplicationUserId(user?.id) !== null;
  const role = user?.role;
  const hasValidRole = role === 'ATHLETE';

  if (pathname.startsWith('/api/')) {
    if (isCrossOriginApiMutation(req)) {
      return NextResponse.json({ error: 'Something went wrong. Reload the page and try again.' }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (!user || !hasValidUser) {
    if (pathname.startsWith('/athlete') || pathname === '/setup' || pathname === '/admin') {
      return NextResponse.redirect(new URL(loginPathFor(pathname + req.nextUrl.search), req.url));
    }
    return NextResponse.next();
  }

  if (!hasValidRole && pathname !== '/setup') {
    if (pathname.startsWith('/share/') || pathname === '/privacy') return NextResponse.next();
    return NextResponse.redirect(new URL('/setup', req.url));
  }

  if (pathname === '/setup' && hasValidRole) {
    return NextResponse.redirect(new URL('/athlete', req.url));
  }

  if (pathname === '/' && role) {
    return NextResponse.redirect(new URL('/athlete', req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
