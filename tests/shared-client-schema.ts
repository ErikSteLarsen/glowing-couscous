import { randomUUID } from 'node:crypto';

// For tests of services that use the app's shared client. Prisma 7 reads
// DATABASE_URL when that client is built, so import this before any lib/ module
// and pass the name to withDisposableDatabase.
export const sharedClientSchema = `test_${randomUUID().replaceAll('-', '')}`;

if (process.env.TEMPOBUILDER_TEST_DATABASE_URL) {
  const url = new URL(process.env.TEMPOBUILDER_TEST_DATABASE_URL);
  url.searchParams.set('schema', sharedClientSchema);
  process.env.DATABASE_URL = url.toString();
}
