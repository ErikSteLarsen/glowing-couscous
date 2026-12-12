import type { PerformanceProfile } from './performance-profile.ts';

export type ProfileRecovery = { name: string; profile: PerformanceProfile };

export function parseProfileRecovery(payload: string): ProfileRecovery | null {
  try {
    const value = JSON.parse(payload) as ProfileRecovery;
    if (!value || typeof value.name !== 'string' || value.profile?.version !== 2) return null;
    const numeric = (candidate: unknown) => candidate === null || (typeof candidate === 'number' && Number.isFinite(candidate));
    const profile = value.profile;
    if (!numeric(profile.heartRateMaxBpm) || !profile.cycling) return null;
    if (![profile.cycling.ftpWatts, profile.cycling.thresholdHrBpm].every(numeric)) return null;
    return { name: value.name, profile: { version: 2, heartRateMaxBpm: profile.heartRateMaxBpm, cycling: { ftpWatts: profile.cycling.ftpWatts, thresholdHrBpm: profile.cycling.thresholdHrBpm } } };
  } catch { return null; }
}
