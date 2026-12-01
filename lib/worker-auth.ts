import { timingSafeEqual } from 'node:crypto';

function matches(expected: string | undefined, received: Buffer) {
  const secret = Buffer.from(expected ?? '');
  return secret.length > 0 && secret.length === received.length && timingSafeEqual(secret, received);
}

/**
 * Background workers accept `Authorization: Bearer <secret>` with either their
 * own secret or `CRON_SECRET`, which Vercel Cron sends on its scheduled GETs.
 */
export function isAuthorizedWorkerRequest(request: Request, dedicatedSecret: string | undefined) {
  const header = request.headers.get('authorization') ?? '';
  const received = Buffer.from(/^Bearer\s+/i.test(header) ? header.replace(/^Bearer\s+/i, '') : '');
  return matches(dedicatedSecret, received) || matches(process.env.CRON_SECRET, received);
}
