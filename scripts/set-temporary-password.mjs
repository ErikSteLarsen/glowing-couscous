// Sets a new random password for one account and signs it out everywhere.
// Usage: pnpm admin:set-password <email> --confirm
// The password is written to a new owner-only file; only its path is printed.
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import bcrypt from 'bcryptjs';
import { createPrismaClient } from '../lib/prisma-client.ts';

const [email, flag] = process.argv.slice(2);
if (!email?.includes('@')) {
  console.error('Usage: pnpm admin:set-password <email> [--confirm]');
  process.exit(1);
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Set DATABASE_URL to the target database first.');
  process.exit(1);
}
const target = new URL(databaseUrl);
const where = `${target.hostname}${target.pathname}`;
if (flag !== '--confirm') {
  console.log(`Would set a temporary password for ${email} on ${where}. Re-run with --confirm.`);
  process.exit(0);
}

const prisma = createPrismaClient(databaseUrl);
try {
  const user = await prisma.user.findFirst({ where: { email: { equals: email.trim(), mode: 'insensitive' } }, select: { id: true } });
  if (!user) {
    console.error(`No account with that email on ${where}.`);
    process.exitCode = 1;
  } else {
    const password = randomBytes(12).toString('base64url');
    const passwordHash = await bcrypt.hash(password, 12);
    // Write the file first so a failed write never leaves an unknown password.
    const directory = await mkdtemp(join(tmpdir(), 'tempobuilder-password-'));
    const file = join(directory, 'temporary-password.txt');
    await writeFile(file, `${password}\n`, { mode: 0o600 });
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash, sessionVersion: { increment: 1 } } }),
      // Expire any emailed reset link but keep its rate-limit window.
      prisma.passwordResetToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date() } }),
    ]);
    console.log(`Set a temporary password for account ${user.id} on ${where} and signed it out everywhere.`);
    console.log(`The password is in ${file}. Send it privately, then delete the file.`);
  }
} finally {
  await prisma.$disconnect();
}
