/** Largest value of a PostgreSQL `integer`, the type of every numeric record ID. */
const MAX_RECORD_ID = 2_147_483_647;

export function isRecordId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= MAX_RECORD_ID;
}

/** Parses a record ID; values the database can't store are rejected instead of failing the query. */
export function parsePositiveInteger(value: unknown): number | null {
  if (typeof value === 'number') {
    return isRecordId(value) ? value : null;
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return isRecordId(parsed) ? parsed : null;
}

export function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function readJsonObject(request: Request) {
  try {
    const value: unknown = await request.json();
    return isJsonObject(value)
      ? { ok: true as const, value }
      : { ok: false as const };
  } catch {
    return { ok: false as const };
  }
}
