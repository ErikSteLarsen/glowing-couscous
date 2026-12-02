import { auth } from '@/auth';
import { parseSessionPrincipal } from '@/lib/auth-principal';

export type AuthenticatedUser = {
  id: number;
  name: string;
  email: string;
};

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const session = await auth();
  if (!session?.user) return null;

  return parseSessionPrincipal(session.user);
}
