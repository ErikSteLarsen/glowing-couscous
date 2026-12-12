import type { TempoZone } from './tempo-blocks.ts';

export type NumericZoneRange = { low: number; high: number };

export const OLYMPIATOPPEN_HEART_RATE_PERCENT_BANDS: Record<TempoZone, NumericZoneRange> = {
  1: { low: 55, high: 72 },
  2: { low: 72, high: 82 },
  3: { low: 82, high: 87 },
  4: { low: 87, high: 92 },
  5: { low: 92, high: 100 },
};

const zones: TempoZone[] = [1, 2, 3, 4, 5];
/** Mirrors Olympiatoppen's HRmax calculator, including its floor/+1 bpm edges. */
export function calculateOlympiatoppenHeartRateZones(maxHeartRate: number | null | undefined): Record<TempoZone, NumericZoneRange> | null {
  if (!maxHeartRate || !Number.isInteger(maxHeartRate) || maxHeartRate < 100 || maxHeartRate > 250) return null;
  const edges = [55, 72, 82, 87, 92, 100].map((percent) => Math.floor(maxHeartRate * percent / 100));
  return {
    1: { low: edges[0], high: edges[1] },
    2: { low: edges[1] + 1, high: edges[2] },
    3: { low: edges[2] + 1, high: edges[3] },
    4: { low: edges[3] + 1, high: edges[4] },
    5: { low: edges[4] + 1, high: edges[5] },
  };
}

export function zoneForHeartRateBpm(heartRateBpm: number, maxHeartRate: number | null | undefined): TempoZone | null {
  const ranges = calculateOlympiatoppenHeartRateZones(maxHeartRate);
  if (!ranges || !Number.isFinite(heartRateBpm)) return null;

  const match = zones.find((zone) => heartRateBpm >= ranges[zone].low && heartRateBpm <= ranges[zone].high);
  if (match) return match;
  return heartRateBpm < ranges[1].low ? 1 : 5;
}
