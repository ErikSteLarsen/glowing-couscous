'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { buttonFocusClassName, ghostButtonClassName, primaryButtonClassName } from '@/components/ui';
import { validatePerformanceProfile, type PerformanceProfile } from '@/lib/performance-profile';
import { setupPath, type SetupPage } from '@/lib/ride/setup-steps';
import { ZONE_BANDS } from '@/lib/workout-zone-intensity';

const zones = [1, 2, 3, 4, 5] as const;
const defaultFtp = 250;
const minFtp = 1;
const maxFtp = 2000;

export function FtpSetup({ profile, revision, rampHref, skip, next }: {
  next: SetupPage;
  profile: PerformanceProfile;
  revision: string;
  rampHref: string | null;
  skip: ReactNode;
}) {
  const router = useRouter();
  const [ftp, setFtp] = useState(String(profile.cycling.ftpWatts ?? defaultFtp));
  const [heartRate, setHeartRate] = useState(String(profile.heartRateMaxBpm ?? ''));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const watts = Number(ftp);
  const wholeWatts = /^\d+$/.test(ftp.trim());
  const validWatts = wholeWatts && watts >= minFtp && watts <= maxFtp;
  const adjust = (delta: number) => setFtp(String(Math.min(maxFtp, Math.max(minFtp, (validWatts ? watts : defaultFtp) + delta))));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (ftp.trim() && !wholeWatts) {
      setError('Enter your FTP in whole watts.');
      return;
    }
    const draft = { ...profile, heartRateMaxBpm: heartRate.trim() ? Number(heartRate) : null, cycling: { ...profile.cycling, ftpWatts: watts } };
    const problem = validatePerformanceProfile(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/account/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ performanceProfile: draft, expectedUpdatedAt: revision }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(result?.error ?? 'Could not save your FTP. Try again.');
      }
      router.refresh();
      router.push(setupPath(next));
    } catch (problem) {
      setError(problem instanceof Error && !(problem instanceof TypeError) ? problem.message : 'Could not save your FTP. Try again.');
      setSaving(false);
    }
  }

  return (
    <form className="ride-setup__ftp-form" onSubmit={save}>
      <div className="ride-setup__panel ride-glass">
        <div className="ride-setup__ftp">
          <div className="ride-setup__stepper">
            <button type="button" className={buttonFocusClassName} aria-label="Lower FTP by 5 watts" onClick={() => adjust(-5)}>−</button>
            <div className="ride-setup__watts">
              <label htmlFor="setup-ftp" className="sr-only">FTP in watts</label>
              <input id="setup-ftp" className={buttonFocusClassName} inputMode="numeric" value={ftp} onChange={(event) => setFtp(event.target.value)} />
              <span aria-hidden="true">W</span>
            </div>
            <button type="button" className={buttonFocusClassName} aria-label="Raise FTP by 5 watts" onClick={() => adjust(5)}>+</button>
          </div>
          <div aria-label="Power zones">
            <svg viewBox="0 0 516 96" preserveAspectRatio="none" className="ride-setup__zones" aria-hidden="true">
              {zones.map((zone, index) => {
                const height = ZONE_BANDS.power[zone].high / ZONE_BANDS.power[5].high * 92;
                return <rect key={zone} x={index * 104} y={96 - height} width={100} height={height} rx={4} fill={`var(--color-zone-${zone})`} fillOpacity={0.9} />;
              })}
            </svg>
            <dl className="ride-setup__zone-labels">
              {zones.map((zone) => {
                const { low, high } = ZONE_BANDS.power[zone];
                return <div key={zone}><dt>Z{zone}</dt><dd className="data">{validWatts ?
                  `${Math.round(watts * low / 100)}${zone === 5 ? '+' : `–${Math.round(watts * high / 100)}`} W` : '—'}</dd></div>;
              })}
            </dl>
          </div>
        </div>
        {rampHref ? (
          <div className="ride-setup__option">
            <div><strong>Don’t know it?</strong><small>Ride the Ramp test and use its result</small></div>
            <Link href={rampHref} className={`${ghostButtonClassName('compact')} ride-quiet`}>Ramp test <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
        ) : null}
        <div className="ride-setup__option">
          <label htmlFor="setup-hr"><strong>Maximum heart rate</strong><small>Optional, for heart-rate zones</small></label>
          <input id="setup-hr" className={buttonFocusClassName} inputMode="numeric" placeholder="bpm" value={heartRate}
            onChange={(event) => setHeartRate(event.target.value)} />
        </div>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-[var(--status-danger)]">{error}</p> : null}
      <div className="ride-setup__actions">
        <button type="submit" disabled={saving} className={`${primaryButtonClassName} ride-action`}>{saving ? 'Saving…' : 'Save FTP'}</button>
        {skip}
      </div>
    </form>
  );
}
