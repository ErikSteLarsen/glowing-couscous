export type ParsedPrincipal = {
  id: number;
  name: string;
  email: string;
};

export function parseApplicationUserId(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function parseSessionPrincipal(user: unknown): ParsedPrincipal | null {
  if (!user || typeof user !== 'object') return null;

  const candidate = user as {
    id?: unknown;
    name?: unknown;
    email?: unknown;
  };
  const id = parseApplicationUserId(candidate.id);
  if (id === null) return null;

  return {
    id,
    name: typeof candidate.name === 'string' ? candidate.name : '',
    email: typeof candidate.email === 'string' ? candidate.email : '',
  };
}
