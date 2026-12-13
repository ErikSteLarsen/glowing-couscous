import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { deleteAllStravaImportsInTransaction, type ActivityImportTransaction } from './activity-import-service.ts';
import { prisma } from './prisma.ts';
import { hasStravaWriteScope } from './strava-post.ts';

export type StravaConnectionSummary = {
  connected: boolean;
  canConnect: boolean;
  athleteName: string | null;
};

class StravaConfigurationError extends Error {}
export class StravaConnectionConflictError extends Error {}
export class StravaProviderError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
/** Strava refused the refresh token: access was revoked, and the connection has been removed. */
export class StravaRevokedError extends StravaProviderError {
  constructor() { super('Strava access was removed. Connect Strava again in Settings.', 404); }
}

/**
 * Strava's v3 API base. `STRAVA_API_BASE_URL` points TempoBuilder at a local stub during development;
 * it is ignored in production so a stray value can never redirect real tokens.
 */
export function stravaApiBase() {
  const override = process.env.STRAVA_API_BASE_URL?.trim();
  if (override && process.env.NODE_ENV !== 'production' && /^http:\/\/(127\.0\.0\.1|localhost):\d+(\/|$)/.test(override)) {
    return override.replace(/\/+$/, '');
  }
  return 'https://www.strava.com/api/v3';
}

/**
 * Strava's OAuth base (authorize, token, revoke). `STRAVA_OAUTH_BASE_URL` points TempoBuilder at the local
 * Strava simulator during development, with the same guard as `stravaApiBase`.
 */
export function stravaOAuthBase() {
  const override = process.env.STRAVA_OAUTH_BASE_URL?.trim();
  if (override && process.env.NODE_ENV !== 'production' && /^http:\/\/(127\.0\.0\.1|localhost):\d+(\/|$)/.test(override)) {
    return override.replace(/\/+$/, '');
  }
  return 'https://www.strava.com/oauth';
}

function requiredEnvironment(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new StravaConfigurationError(`${name} is not configured.`);
  return value;
}

function tokenKey() {
  const encoded = requiredEnvironment('STRAVA_TOKEN_ENCRYPTION_KEY');
  if (!/^[0-9a-f]{64}$/i.test(encoded)) {
    throw new StravaConfigurationError('STRAVA_TOKEN_ENCRYPTION_KEY must be a 32-byte key encoded as 64 hexadecimal characters.');
  }
  return Buffer.from(encoded, 'hex');
}

function encryptToken(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `v1.${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptToken(value: string) {
  const [version, encodedIv, encodedTag, encodedData] = value.split('.');
  if (version !== 'v1' || !encodedIv || !encodedTag || !encodedData) throw new Error('TempoBuilder couldn’t use your Strava connection. Disconnect Strava in Settings, then connect it again.');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(encodedIv, 'base64url'));
  decipher.setAuthTag(Buffer.from(encodedTag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(encodedData, 'base64url')), decipher.final()]).toString('utf8');
}

function stravaClient() {
  return {
    clientId: requiredEnvironment('STRAVA_CLIENT_ID'),
    clientSecret: requiredEnvironment('STRAVA_CLIENT_SECRET'),
  };
}

async function readJson(response: Response): Promise<unknown> {
  let value: unknown;
  try { value = await response.json(); } catch { value = null; }
  if (!response.ok) {
    const message = response.status === 401 || response.status === 403
      ? 'Strava stopped accepting TempoBuilder’s connection. Connect Strava again in Settings.'
      : response.status === 429
        ? 'Strava is busy. Try again in a few minutes.'
        : 'Strava isn’t responding right now. Try again later.';
    throw new StravaProviderError(message, response.status);
  }
  return value;
}

async function postToken(fields: Record<string, string>) {
  const { clientId, clientSecret } = stravaClient();
  const body = new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...fields });
  return asRecord(await readJson(await fetch(`${stravaOAuthBase()}/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  })));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}
function asString(value: unknown, fallback = '') { return typeof value === 'string' ? value : fallback; }
function asNumber(value: unknown): number | null { return typeof value === 'number' && Number.isFinite(value) ? value : null; }
async function getConnection(userId: number) {
  return prisma.stravaConnection.findUnique({ where: { userId } });
}

async function getActiveAccessToken(connection: NonNullable<Awaited<ReturnType<typeof getConnection>>>) {
  const refreshThreshold = Math.floor(Date.now() / 1000) + 3600;
  if (connection.expiresAt > refreshThreshold) return decryptToken(connection.accessTokenEncrypted);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const latest = await prisma.stravaConnection.findUnique({ where: { id: connection.id } });
    if (!latest) throw new Error('Strava is no longer connected. Connect it again in Settings.');
    if (latest.expiresAt > refreshThreshold) return decryptToken(latest.accessTokenEncrypted);

    const now = new Date();
    const leaseUntil = new Date(now.getTime() + 30_000);
    const claim = await prisma.stravaConnection.updateMany({
      where: {
        id: latest.id,
        refreshTokenEncrypted: latest.refreshTokenEncrypted,
        expiresAt: { lte: refreshThreshold },
        OR: [{ refreshLockUntil: null }, { refreshLockUntil: { lte: now } }],
      },
      data: { refreshLockUntil: leaseUntil },
    });
    if (claim.count === 0) {
      for (let check = 0; check < 30; check += 1) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        const refreshed = await prisma.stravaConnection.findUnique({ where: { id: connection.id } });
        if (!refreshed) throw new Error('Strava is no longer connected. Connect it again in Settings.');
        if (refreshed.expiresAt > refreshThreshold) return decryptToken(refreshed.accessTokenEncrypted);
        if (!refreshed.refreshLockUntil || refreshed.refreshLockUntil <= new Date()) break;
      }
      continue;
    }

    const ownedClaim = { id: latest.id, refreshLockUntil: leaseUntil, refreshTokenEncrypted: latest.refreshTokenEncrypted };
    try {
      const previousRefresh = decryptToken(latest.refreshTokenEncrypted);
      const token = await postToken({ grant_type: 'refresh_token', refresh_token: previousRefresh });
      const accessToken = asString(token.access_token);
      const refreshToken = asString(token.refresh_token);
      const expiresAt = asNumber(token.expires_at);
      if (!accessToken || !refreshToken || expiresAt === null) throw new Error('Strava didn’t respond as expected. Try again in a moment.');
      const saved = await prisma.stravaConnection.updateMany({
        where: ownedClaim,
        data: {
          accessTokenEncrypted: encryptToken(accessToken),
          refreshTokenEncrypted: encryptToken(refreshToken),
          expiresAt,
          refreshLockUntil: null,
        },
      });
      if (saved.count === 1) return accessToken;
    } catch (error) {
      if (isRevokedGrant(error)) {
        // A reconnect can replace the token while this refresh is in flight.
        if (await removeLocalConnection(latest, ownedClaim) !== null) throw new StravaRevokedError();
        continue;
      }
      await prisma.stravaConnection.updateMany({
        where: ownedClaim,
        data: { refreshLockUntil: null },
      });
      throw error;
    }
  }
  throw new Error('TempoBuilder is reconnecting to Strava. Try again in a moment.');
}

/** Strava answers a revoked or invalid refresh token with 400 (invalid grant) or 401. */
function isRevokedGrant(error: unknown) {
  return error instanceof StravaProviderError && (error.status === 400 || error.status === 401);
}

async function revokeProviderToken(token: string) {
  try {
    const { clientId, clientSecret } = stravaClient();
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const response = await fetch(`${stravaOAuthBase()}/revoke`, {
      method: 'POST',
      headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, token_type_hint: 'refresh_token' }),
      cache: 'no-store',
      signal: AbortSignal.timeout(3_000),
    });
    return response.ok;
  } catch {
    // Local credential and data removal must not depend on Strava being reachable.
    return false;
  }
}

export type StravaWriteAccess =
  | { state: 'not-connected'; canConnect: boolean }
  | { state: 'needs-scope' }
  | { state: 'ready' };

function canConnectStrava() {
  return Boolean(
    process.env.STRAVA_CLIENT_ID?.trim() && process.env.STRAVA_CLIENT_SECRET?.trim() &&
    /^[0-9a-f]{64}$/i.test(process.env.STRAVA_TOKEN_ENCRYPTION_KEY?.trim() ?? ''),
  );
}

export const stravaService = {
  /** Whether TempoBuilder may upload activities for this user: connected, and granted `activity:write`. */
  async writeAccessForUser(userId: number): Promise<StravaWriteAccess> {
    const connection = await getConnection(userId);
    if (!connection) return { state: 'not-connected', canConnect: canConnectStrava() };
    return hasStravaWriteScope(connection.scopes) ? { state: 'ready' } : { state: 'needs-scope' };
  },

  /** A fresh access token for uploads, refreshing it when it is about to expire. */
  async writeTokenForUser(userId: number) {
    const connection = await getConnection(userId);
    if (!connection) throw new StravaProviderError('Connect Strava first.', 404);
    if (!hasStravaWriteScope(connection.scopes)) throw new StravaProviderError('Reconnect Strava to allow posting.', 403);
    return getActiveAccessToken(connection);
  },

  async connectionForUser(userId: number): Promise<StravaConnectionSummary> {
    const connection = await getConnection(userId);
    return {
      connected: connection !== null,
      canConnect: canConnectStrava(),
      athleteName: connection?.athleteName ?? null,
    };
  },

  async connectAccount(userId: number, code: string, callbackScopes: string) {
    const token = await postToken({ grant_type: 'authorization_code', code });
    const athlete = asRecord(token.athlete);
    const athleteId = athlete.id;
    const accessToken = asString(token.access_token);
    const refreshToken = asString(token.refresh_token);
    const expiresAt = asNumber(token.expires_at);
    const scopes = asString(token.scope, callbackScopes);
    const acceptedScopes = scopes.split(/[\s,]+/).filter(Boolean);
    if (!athleteId || !accessToken || !refreshToken || expiresAt === null) {
      throw new Error('Strava didn’t respond as expected. Try connecting again.');
    }
    const athleteName = [asString(athlete.firstname), asString(athlete.lastname)].filter(Boolean).join(' ') || null;
    const authorizedAt = new Date();
    if (!hasStravaWriteScope(scopes)) {
      throw new Error('Allow TempoBuilder to upload activities when connecting Strava.');
    }
    const existingAthlete = await prisma.stravaConnection.findUnique({ where: { athleteId: String(athleteId) }, select: { userId: true } });
    if (existingAthlete && existingAthlete.userId !== userId) {
      // An OAuth code exchange can rotate credentials; preserve the existing owner's connection without relinking it.
      await prisma.stravaConnection.update({
        where: { athleteId: String(athleteId) },
        data: {
          athleteName,
          accessTokenEncrypted: encryptToken(accessToken),
          refreshTokenEncrypted: encryptToken(refreshToken),
          expiresAt,
          refreshLockUntil: null,
          scopes: acceptedScopes.join(' '),
          authorizedAt,
        },
      });
      throw new StravaConnectionConflictError('That Strava account is already linked to another TempoBuilder account.');
    }
    const existingConnection = await getConnection(userId);
    let previousProviderRevoked = true;
    if (existingConnection && existingConnection.athleteId !== String(athleteId)) {
      let previousRefreshToken = '';
      try { previousRefreshToken = decryptToken(existingConnection.refreshTokenEncrypted); } catch { /* Remove invalid local credentials below. */ }
      await removeLocalConnection(existingConnection);
      previousProviderRevoked = previousRefreshToken ? await revokeProviderToken(previousRefreshToken) : false;
    }
    try {
      const connection = await prisma.stravaConnection.upsert({
        where: { userId },
        create: {
          userId,
          athleteId: String(athleteId),
          athleteName,
          accessTokenEncrypted: encryptToken(accessToken),
          refreshTokenEncrypted: encryptToken(refreshToken),
          expiresAt,
          scopes: acceptedScopes.join(' '),
          authorizedAt,
        },
        update: {
          athleteId: String(athleteId),
          athleteName,
          accessTokenEncrypted: encryptToken(accessToken),
          refreshTokenEncrypted: encryptToken(refreshToken),
          expiresAt,
          refreshLockUntil: null,
          scopes: acceptedScopes.join(' '),
          authorizedAt,
        },
      });
      return { connection, previousProviderRevoked };
    } catch (error) {
      if (isUniqueConflict(error)) throw new StravaConnectionConflictError('That Strava account is already linked to another TempoBuilder account.');
      throw error;
    }
  },

  async disconnectForUser(userId: number) {
    const connection = await getConnection(userId);
    if (!connection) return { disconnected: false, removedActivities: 0 };
    let refreshToken = '';
    try { refreshToken = decryptToken(connection.refreshTokenEncrypted); } catch { /* Local removal still takes priority. */ }
    const removedActivities = await removeLocalConnection(connection) ?? 0;
    const providerRevoked = refreshToken ? await revokeProviderToken(refreshToken) : false;
    return { disconnected: true, removedActivities, providerRevoked };
  },

  async revokeDeletedConnection(encryptedRefreshToken: string) {
    try { return await revokeProviderToken(decryptToken(encryptedRefreshToken)); }
    catch { return false; }
  },
};

/** Removes the connection and every activity downloaded from Strava, in one transaction. */
async function removeLocalConnection(
  connection: { id: string; userId: number },
  refreshClaim?: { refreshLockUntil: Date; refreshTokenEncrypted: string },
) {
  return prisma.$transaction(async (transaction) => {
    const locked = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "StravaConnection"
      WHERE "id" = ${connection.id} AND "userId" = ${connection.userId}
      ${refreshClaim ? Prisma.sql`AND "refreshLockUntil" = ${refreshClaim.refreshLockUntil}
        AND "refreshTokenEncrypted" = ${refreshClaim.refreshTokenEncrypted}` : Prisma.empty}
      FOR UPDATE
    `;
    if (locked.length === 0) return null;
    const removedActivities = await deleteAllStravaImportsInTransaction(
      transaction as unknown as ActivityImportTransaction,
      connection.userId,
    );
    await transaction.stravaConnection.deleteMany({ where: { id: connection.id, userId: connection.userId } });
    return removedActivities;
  }, { timeout: 30_000 });
}

function isUniqueConflict(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'P2002');
}
