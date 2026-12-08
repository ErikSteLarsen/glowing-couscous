import { cache } from 'react';
import { auth } from '@/auth';
import { parseSessionPrincipal } from '@/lib/auth-principal';

export type AuthenticatedUser = {
  id: number;
  name: string;
  email: string;
};

/**
 * The signed-in user, checked against the database once per Server Component
 * render: a page, its layout and its metadata share that read. Nothing is kept
 * between requests, and route handlers check on every call. A Server Action
 * that signs the user out and reads them again in the same render would see
 * the cached user, so re-check through `auth()` there.
 */
export const getCurrentUser = cache(async (): Promise<AuthenticatedUser | null> => {
  const session = await auth();
  if (!session?.user) return null;

  return parseSessionPrincipal(session.user);
});
