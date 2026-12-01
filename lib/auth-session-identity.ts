import { normalizeStoredRole, parseApplicationUserId } from './auth-principal.ts';
import { prisma } from './prisma.ts';

export async function loadValidSessionIdentity(id: unknown, sessionVersion: number | undefined) {
  const userId = parseApplicationUserId(id);
  if (userId === null) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true, name: true, email: true, sessionVersion: true },
  });
  if (user?.sessionVersion !== (sessionVersion ?? 0)) return null;
  return { ...user, role: normalizeStoredRole(user.role) };
}
