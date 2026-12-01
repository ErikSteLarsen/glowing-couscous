import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Undo for a removed Calendar workout. The removed row travels back to the
 * browser sealed (AES-GCM, bound to the account), so restoring it needs no
 * soft-delete column and cannot be forged or replayed for another account.
 */
const UNDO_LIFETIME_MS = 15 * 60 * 1000;

function undoKey() {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  return secret ? Buffer.from(hkdfSync('sha256', secret, '', 'tempobuilder/session-undo/v1', 32)) : null;
}

const aad = (athleteId: number) => Buffer.from(`session-undo:${athleteId}`);

/** A token for `snapshot`, or null when the server has no secret to seal it with. */
export function sealSessionUndo(athleteId: number, snapshot: unknown, now = Date.now()): string | null {
  const key = undoKey();
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aad(athleteId));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify({ expiresAt: now + UNDO_LIFETIME_MS, snapshot })), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

/** The sealed snapshot when `token` was issued to this account and has not expired, otherwise null. */
export function openSessionUndo(athleteId: number, token: unknown, now = Date.now()): unknown {
  const key = undoKey();
  if (!key || typeof token !== 'string' || !/^[\w-]{40,400000}$/.test(token)) return null;
  try {
    const bytes = Buffer.from(token, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    decipher.setAAD(aad(athleteId));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const parsed: unknown = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || !('expiresAt' in parsed) || typeof parsed.expiresAt !== 'number') return null;
    return now < parsed.expiresAt && 'snapshot' in parsed ? parsed.snapshot : null;
  } catch {
    return null;
  }
}
