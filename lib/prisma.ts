import type { PrismaClient } from './generated/prisma/client.ts';
import { createPrismaClient } from './prisma-client.ts';

declare global {
  var prisma: PrismaClient | undefined;
}

export const prisma =
  global.prisma ||
  createPrismaClient(process.env.DATABASE_URL, {
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  global.prisma = prisma;
}
