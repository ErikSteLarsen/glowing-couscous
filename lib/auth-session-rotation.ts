import { createHmac, timingSafeEqual } from 'node:crypto';

const PROOF_LIFETIME_MS = 60_000;

type Rotation = { userId: number; from: number; to: number };

function signature(payload: string, secret: string) {
  return createHmac('sha256', secret).update(`session-rotation:${payload}`).digest('base64url');
}

/**
 * A short-lived, server-signed note that lets the session that changed its own
 * credentials move to the new session version while every other session is
 * rejected. Only server code sees it: it is passed to `unstable_update`, never
 * to the browser, and a client `update()` call cannot forge it without AUTH_SECRET.
 */
export function signSessionRotation(rotation: Rotation, { secret = process.env.AUTH_SECRET, now = Date.now() } = {}) {
  if (!secret) throw new Error('AUTH_SECRET is required to keep the session signed in');
  const payload = `${rotation.userId}.${rotation.from}.${rotation.to}.${now + PROOF_LIFETIME_MS}`;
  return `${payload}.${signature(payload, secret)}`;
}

/** The session version to move this token to, or null when the proof doesn't apply to it. */
export function acceptSessionRotation(
  data: unknown,
  token: { userId?: unknown; sessionVersion?: unknown },
  { secret = process.env.AUTH_SECRET, now = Date.now() } = {},
): number | null {
  const proof = data && typeof data === 'object' ? (data as { sessionRotation?: unknown }).sessionRotation : undefined;
  if (!secret || typeof proof !== 'string') return null;
  const match = /^(\d+)\.(\d+)\.(\d+)\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(proof);
  if (!match) return null;
  const [, userId, from, to, expiresAt, given] = match;
  const expected = Buffer.from(signature(`${userId}.${from}.${to}.${expiresAt}`, secret));
  const received = Buffer.from(given);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
  if (Number(expiresAt) < now) return null;
  if (Number(userId) !== token.userId || Number(from) !== (token.sessionVersion ?? 0)) return null;
  return Number(to);
}
