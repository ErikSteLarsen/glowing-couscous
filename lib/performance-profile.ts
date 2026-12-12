export type PerformanceProfile = {
  version: 2;
  heartRateMaxBpm: number | null;
  cycling: { ftpWatts: number | null; thresholdHrBpm: number | null };
};

export function createEmptyPerformanceProfile(): PerformanceProfile {
  return { version: 2, heartRateMaxBpm: null, cycling: { ftpWatts: null, thresholdHrBpm: null } };
}

/** Older profiles also stored running and swimming values; those are dropped here. */
export function normalizePerformanceProfile(input: unknown): PerformanceProfile {
  const value = asRecord(input);
  const cycling = asRecord(value.cycling);
  return {
    version: 2,
    heartRateMaxBpm: boundedInteger(value.heartRateMaxBpm, 100, 250),
    cycling: { ftpWatts: positiveNumber(cycling.ftpWatts), thresholdHrBpm: positiveNumber(cycling.thresholdHrBpm) },
  };
}

export function validatePerformanceProfile(input: unknown): string | null {
  const value = asRecord(input);
  const heartRateMax = value.heartRateMaxBpm;
  if (heartRateMax !== null && heartRateMax !== undefined && heartRateMax !== '' && boundedInteger(heartRateMax, 100, 250) === null) {
    return 'Maximum heart rate must be a whole number between 100 and 250 bpm.';
  }
  const cycling = asRecord(value.cycling);
  for (const [field, [min, max]] of Object.entries({ ftpWatts: [1, 2000], thresholdHrBpm: [1, 250] })) {
    const metric = cycling[field];
    if (metric !== null && metric !== undefined && metric !== '' && (typeof metric !== 'number' || !Number.isFinite(metric) || metric < min || metric > max)) {
      return `Cycling ${field === 'ftpWatts' ? 'FTP' : 'threshold heart rate'} must be between ${min} and ${max}${field === 'ftpWatts' ? ' watts' : '\u00A0bpm'}.`;
    }
  }
  return null;
}
export function parsePerformanceProfileJson(input: string | null | undefined): PerformanceProfile {
  if (!input) return createEmptyPerformanceProfile();
  try {
    return normalizePerformanceProfile(JSON.parse(input));
  } catch {
    return createEmptyPerformanceProfile();
  }
}

export function serializePerformanceProfile(profile: unknown): string {
  return JSON.stringify(normalizePerformanceProfile(profile));
}

function positiveNumber(input: unknown): number | null {
  if (input === null || input === undefined || input === '') return null;
  const value = Number(input);
  return Number.isFinite(value) && value > 0 && value <= 1000000 ? value : null;
}

function boundedInteger(input: unknown, min: number, max: number): number | null {
  if (input === null || input === undefined || input === '') return null;
  const value = Number(input);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

function asRecord(input: unknown): Record<string, unknown> {
  return input && typeof input === 'object' ? input as Record<string, unknown> : {};
}
