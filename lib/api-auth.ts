import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { parseSessionPrincipal } from '@/lib/auth-principal';

const unauthorized = NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

export async function requireSignedInUser() {
  const session = await auth();
  const user = parseSessionPrincipal(session?.user);
  if (!user) return { user: null, error: unauthorized };
  return { user, error: null };
}
