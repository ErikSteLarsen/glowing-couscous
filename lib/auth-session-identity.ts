import type { Prisma } from '@prisma/client';
import type { JWT } from 'next-auth/jwt';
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

export async function loadOAuthSessionUser(subject: string, token: JWT | null) {
  const userId = parseApplicationUserId(subject);
  const sessionVersion = token?.sessionVersion;
  if (userId === null || token?.sub !== subject || token.userId !== userId || sessionVersion === undefined) return null;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return user?.sessionVersion === sessionVersion ? user : null;
}

export async function lockSessionVersion(tx: Prisma.TransactionClient, userId: number) {
  const [user] = await tx.$queryRaw<Array<{ sessionVersion: number }>>`
    SELECT "sessionVersion" FROM "User" WHERE "id" = ${userId} FOR UPDATE
  `;
  return user?.sessionVersion;
}
