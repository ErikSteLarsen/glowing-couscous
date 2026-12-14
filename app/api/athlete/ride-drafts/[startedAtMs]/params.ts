/** A ride's start instant in epoch milliseconds, as the recorder stored it. */
export function parseStartedAtMs(value: string): number | null {
  if (!/^[1-9]\d{0,15}$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= 8.64e15 ? parsed : null;
}

/** A count of seconds in a query parameter. */
export function parseNonNegativeInteger(value: string): number | null {
  return /^(0|[1-9]\d{0,8})$/.test(value) ? Number(value) : null;
}
