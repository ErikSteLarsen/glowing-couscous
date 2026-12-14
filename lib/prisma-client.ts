import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from './generated/prisma/client.ts';

// pg would otherwise use PG* variables or localhost when no URL is configured.
const UNCONFIGURED_URL = 'postgresql://database-url-is-not-set.invalid/none';

/** Builds a client over node-postgres, the one place that knows how to connect. */
export function createPrismaClient(
  url = process.env.DATABASE_URL,
  options?: { log?: Prisma.LogLevel[] },
) {
  const connectionString = url || UNCONFIGURED_URL;
  // pg ignores Prisma's `?schema=`: the adapter qualifies model queries and
  // search_path covers raw SQL. `public` is already on that path, and Neon's
  // pooler rejects the startup option, so only other schemas send it.
  const params = URL.canParse(connectionString) ? new URL(connectionString).searchParams : null;
  const schema = params?.get('schema') || 'public';
  const channelBinding = params?.get('channel_binding');
  const adapter = new PrismaPg({
    connectionString,
    enableChannelBinding: channelBinding === 'require' || channelBinding === 'prefer',
    // Prisma 6 sized the pool as CPUs * 2 + 1, which is 5 on Vercel.
    max: 5,
    // Prisma 6 limits. pg alone waits forever to connect and drops idle connections after 10s.
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 300_000,
    // Idle connections must not hold a script or test process open, as before.
    allowExitOnIdle: true,
    ...(schema !== 'public' ? { options: `-c search_path="${schema}"` } : {}),
    // The adapter drops timestamptz offsets, so every session must be UTC. The pool
    // awaits this before first use and discards the connection if it fails. Not a
    // startup option, which Neon's pooler rejects.
    onConnect: async (client) => {
      await client.query("SET TIME ZONE 'UTC'");
    },
  }, { schema });
  return new PrismaClient({ ...options, adapter });
}
