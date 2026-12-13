import { wattZone } from '@/lib/power-zone';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';

/** Reserve full-color digits for the current effort. Keep the unit with its caller. */
export function PowerValue({ watts, ftp, live = false }: {
  watts: number | null | undefined;
  ftp: number | null | undefined;
  live?: boolean;
}) {
  const value = watts == null || !Number.isFinite(watts) ? null : Math.round(watts);
  const zone = wattZone(value, ftp);
  if (!zone) return <>{value ?? '--'}</>;
  const { solid, label } = getTempoZoneMeta(zone);
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="inline-flex items-center gap-1 text-xs font-medium tracking-normal text-[var(--text-secondary)]">
        {!live && <span aria-hidden="true" className="h-2.5 w-0.5 rounded-full" style={{ background: solid }} />}
        {label}
      </span>
      <span style={{ color: live ? solid : undefined }}>{value}</span>
    </span>
  );
}
