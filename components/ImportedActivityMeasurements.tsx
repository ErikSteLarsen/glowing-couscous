'use client';

import { useEffect, useState } from 'react';
import { ActivityMetricPreview } from '@/components/ActivityMetricPreview';
import { dangerTextClassName } from '@/components/ui';
import type { ActivitySeriesPoint } from '@/lib/activity-series';
import { ImportedWorkoutAnalysis } from '@/components/ImportedWorkoutAnalysis';

type Telemetry = { version: 1; distanceMeters: number | null; elevationGainMeters: number | null; points: ActivitySeriesPoint[] };

export function ImportedActivityMeasurements({ activityId, durationSec, sport }: { activityId: number; durationSec: number; sport: string }) {
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/activity-imports/${activityId}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { error?: string; telemetry?: Telemetry };
        if (!response.ok || !result.telemetry) throw new Error(result.error || 'Could not load the recorded data.');
        return result.telemetry;
      })
      .then((result) => { if (!controller.signal.aborted) setTelemetry(result); })
      .catch((reason: unknown) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Could not load the recorded data.'); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [activityId]);

  if (loading) return <p role="status" className="text-[13px] text-[var(--text-secondary)]">Loading recorded data…</p>;
  if (error) return <p role="alert" className={dangerTextClassName}>{error}</p>;
  if (!telemetry) return null;

  return (
    <div className="space-y-5">
      <ImportedWorkoutAnalysis activityId={activityId} />
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-[var(--text-secondary)]">
        {telemetry.distanceMeters !== null ? <span>Distance {(telemetry.distanceMeters / 1000).toFixed(2)}&nbsp;km</span> : null}
        {telemetry.elevationGainMeters !== null ? <span>Elevation gain {Math.round(telemetry.elevationGainMeters)}&nbsp;m</span> : null}
      </div>
      <ActivityMetricPreview points={telemetry.points} durationSec={durationSec} distanceMeters={telemetry.distanceMeters} sport={sport} />
    </div>
  );
}
