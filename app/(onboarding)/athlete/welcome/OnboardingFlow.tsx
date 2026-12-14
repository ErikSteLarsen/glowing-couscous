'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { BrandMark, BrandName } from '@/components/BrandMark';
import { CatalogProfile } from '@/components/library/CatalogProfile';
import { Badge, dangerTextClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { formatDuration } from '@/lib/format-duration';
import { ONBOARDING_FTP, recommendedFollowMode } from '@/lib/onboarding';
import { currentBluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { detectRideOs } from '@/lib/ride/launch';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import { ZONE_BANDS } from '@/lib/workout-zone-intensity';
import styles from './onboarding.module.css';

type ProfileStep = { startSec: number; durationSec: number; startPct: number; endPct: number; kind: string };

export type OnboardingWorkout = {
  slug: string;
  name: string;
  durationSec: number;
  steps: ProfileStep[];
};


type FollowMode = 'trainer' | 'timer';

const STEP_NAMES = ['Power zones', 'Ride setup'] as const;
const LAST_STEP = STEP_NAMES.length - 1;
const ZONES = [1, 2, 3, 4, 5] as const;

const FOLLOW_MODES: { mode: FollowMode; label: string; hint: string }[] = [
  { mode: 'trainer', label: 'Smart trainer', hint: 'Computer or Android with Chrome or Edge, or the desktop app' },
  { mode: 'timer', label: 'Block timer', hint: 'Any phone or browser, no connection' },
];

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const subscribeToNothing = () => () => {};

/** The best way to follow a workout in this browser, from the Start workout chooser's rules. Client only. */
function currentFollowMode(): FollowMode {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return recommendedFollowMode({
    os: detectRideOs({ platform: nav.userAgentData?.platform ?? nav.platform, userAgent: nav.userAgent, maxTouchPoints: nav.maxTouchPoints }),
    webBluetooth: currentBluetoothBlocker() === null,
    inDesktopApp: window.tempoDesktop?.isDesktop === true,
  });
}

/** A zone's range in watts, or in % of FTP when FTP was skipped. */
function zoneRange(zone: (typeof ZONES)[number], ftp: number | null) {
  const band = ZONE_BANDS.power[zone];
  const low = ftp === null ? band.low : Math.round((band.low / 100) * ftp);
  const high = ftp === null ? band.high : Math.round((band.high / 100) * ftp);
  if (zone === 1) return `<${high}`;
  if (zone === 5) return `${low}+`;
  return `${low}–${high}`;
}

function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

function stepLabel(kind: string) {
  return kind === 'warmup' ? 'Warm-up' : kind === 'cooldown' ? 'Cool-down' : kind === 'recovery' || kind === 'pause' ? 'Recovery' : 'Effort';
}

const PREVIEW_SECONDS = 4;

function usePreviewClock(workout: OnboardingWorkout) {
  const firstEffort = workout.steps.find((step) => step.kind === 'work');
  const start = Math.max(0, (firstEffort?.startSec ?? 0) - 2);
  const [secondsPlayed, setSecondsPlayed] = useState(0);

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;
    let played = 0;

    function syncClock() {
      window.clearTimeout(timer);
      if (document.hidden || motion.matches || played >= PREVIEW_SECONDS) return;

      // Schedule one tick at a time so a suspended tab never replays missed seconds.
      timer = window.setTimeout(() => {
        if (document.hidden || motion.matches) return;
        played += 1;
        setSecondsPlayed(played);
        syncClock();
      }, 1000);
    }

    document.addEventListener('visibilitychange', syncClock);
    motion.addEventListener('change', syncClock);
    syncClock();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncClock);
      motion.removeEventListener('change', syncClock);
    };
  }, []);

  const elapsed = Math.min(start + secondsPlayed, Math.max(0, workout.durationSec - 1));
  const index = Math.max(0, workout.steps.findIndex((step) => elapsed < step.startSec + step.durationSec));
  const step = workout.steps[index];
  return { elapsed, index, step, next: workout.steps[index + 1] ?? null, left: step ? step.startSec + step.durationSec - elapsed : 0 };
}

export function OnboardingFlow({ initialFtp, workout, destination }: {
  initialFtp: number;
  workout: OnboardingWorkout | null;
  destination: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [ftp, setFtp] = useState(initialFtp);
  const [shownFtp, setShownFtp] = useState(initialFtp);
  const shownFtpRef = useRef(initialFtp);
  // Only choices the person continued past are saved.
  const [confirmedFtp, setConfirmedFtp] = useState<number | null>(null);
  const [followMode, setFollowMode] = useState<FollowMode | null>(null);
  // Worked out from this browser once hydrated; the server render shows no badge.
  const recommended = useSyncExternalStore(subscribeToNothing, currentFollowMode, () => null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const movedStep = useRef(false);

  const shownMode = followMode ?? recommended ?? 'trainer';

  // The FTP and zone numbers ease toward the slider instead of jumping.
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const current = shownFtpRef.current;
      const next = prefersReducedMotion() || Math.abs(ftp - current) < 0.5 ? ftp : current + (ftp - current) * 0.2;
      shownFtpRef.current = next;
      setShownFtp(next);
      if (next !== ftp) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ftp]);

  useEffect(() => {
    if (movedStep.current) headingRef.current?.focus();
  }, [step]);

  function go(next: number) {
    movedStep.current = true;
    setError('');
    setStep(Math.max(0, Math.min(LAST_STEP, next)));
  }

  function next() {
    if (step === 0) setConfirmedFtp(ftp);
    if (step === LAST_STEP) {
      void finish({ ftpWatts: confirmedFtp });
      return;
    }
    go(step + 1);
  }

  /** Saves the given choices and onboardedAt in one request. Skip setup sends none. */
  async function finish(choices: { ftpWatts: number | null }) {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/athlete/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(choices),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as { error?: string };
        setError(payload.error ?? 'We couldn’t save your setup. Try again.');
        setSaving(false);
        return;
      }
      router.replace(destination);
    } catch {
      setError('We couldn’t save your setup. Check your connection and try again.');
      setSaving(false);
    }
  }

  const finishLabel = destination === '/athlete' ? 'Go to Home' : 'Continue';

  return (
    <main className={styles.app}>
      <section className={styles.guide} aria-labelledby="onboarding-heading">
        <div className={styles.top}>
          <BrandMark />
          <BrandName />
          <button type="button" className={styles.skip} onClick={() => void finish({ ftpWatts: null })} disabled={saving}>Skip setup</button>
        </div>

        <ol className={styles.rail} aria-hidden="true">
          {STEP_NAMES.map((name, index) => <li key={name} data-state={index < step ? 'done' : index === step ? 'on' : 'next'} />)}
        </ol>

        <div className={styles.step} key={step}>
          <p className={styles.eyebrow}>{STEP_NAMES[step]}</p>
          <h1 id="onboarding-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
            {step === 0 ? 'Set your bike power.' : 'How to start a ride'}
          </h1>

          {step === 0 ? (
            <>
              <p className={styles.lead}>FTP is the power you can hold for about an hour. Workout targets set as a percentage of FTP use this number. Not sure? Make a guess. You can change it later in Profile, where you can also set heart rate targets.</p>
              <div className={styles.ftp}>
                <p className={styles.ftpValue} aria-hidden="true">{Math.round(shownFtp)}<small>W FTP</small></p>
                <input
                  type="range"
                  className={styles.range}
                  min={ONBOARDING_FTP.min}
                  max={ONBOARDING_FTP.max}
                  step={ONBOARDING_FTP.step}
                  value={ftp}
                  aria-label="Functional threshold power in watts"
                  aria-valuetext={`${ftp} watts`}
                  aria-describedby="ftp-hint"
                  style={{ '--p': `${((ftp - ONBOARDING_FTP.min) / (ONBOARDING_FTP.max - ONBOARDING_FTP.min)) * 100}%` } as React.CSSProperties}
                  onChange={(event) => setFtp(Number(event.target.value))}
                />
                <p id="ftp-hint" className={styles.hint}>Drag, or use ← → for 5 W steps</p>
              </div>
              <button type="button" className={styles.textButton} onClick={() => { setConfirmedFtp(null); go(1); }}>Skip this step</button>
            </>
          ) : null}

          {step === LAST_STEP ? (
            <>
              <p className={styles.lead}>You can choose each time you start a workout.</p>
              <div className={styles.choices}>
                {FOLLOW_MODES.map((entry) => (
                  <button key={entry.mode} type="button" className={styles.choice} aria-pressed={shownMode === entry.mode} onClick={() => setFollowMode(entry.mode)}>
                    <b>{entry.label}</b>
                    <span>{entry.hint}</span>
                    {recommended === entry.mode ? <em><Badge tone="brand">Recommended</Badge></em> : null}
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </section>

      <div className={styles.stage} data-step={step}>
        <div className={styles.grid} aria-hidden="true" />

        {step === 0 ? (
          <div className={styles.card}>
            <h2 className={styles.cardTitle}><span>Power zones</span><b>{Math.round(shownFtp)} W</b></h2>
            <div className={styles.zones}>
              {ZONES.map((zone) => {
                const meta = getTempoZoneMeta(zone);
                return (
                  <div key={zone} className={styles.zone} style={{ '--c': meta.solid } as React.CSSProperties}>
                    <div className={styles.zoneName}>{meta.label} {meta.name}</div>
                    <div className={styles.zoneWatts}>
                      {zoneRange(zone, shownFtp)}<small> W</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {step === LAST_STEP && workout ? (
          shownMode === 'trainer'
            ? <div className={styles.card}><TrainerPreview workout={workout} ftp={confirmedFtp} /></div>
            : <TimerPreview workout={workout} ftp={confirmedFtp} />
        ) : null}
      </div>

      <div className={styles.actions}>
        {error ? <p className={`${dangerTextClassName} mb-3`} role="alert">{error}</p> : null}
        <div className={styles.nav}>
          {step > 0 ? <button type="button" className={secondaryButtonClassName} onClick={() => go(step - 1)} disabled={saving}>Back</button> : null}
          <button type="button" className={`${primaryButtonClassName} ${styles.primary}`} onClick={next} disabled={saving}>
            {step === LAST_STEP ? (saving ? 'Saving…' : finishLabel) : 'Continue'}
          </button>
        </div>
      </div>

    </main>
  );
}

function targetText(pct: number, ftp: number | null) {
  return ftp !== null ? `${Math.round((pct / 100) * ftp)} W` : `${Math.round(pct)}% FTP`;
}

function TrainerPreview({ workout, ftp }: { workout: OnboardingWorkout; ftp: number | null }) {
  const { elapsed, index, step, left } = usePreviewClock(workout);
  const pct = step ? (step.startPct + step.endPct) / 2 : 0;
  const power = Math.round(ftp === null ? pct : (pct / 100) * ftp);
  return (
    <>
      <h2 className={styles.cardTitle}><span>Block {index + 1} of {workout.steps.length}</span><b>Smart trainer preview</b></h2>
      <div className={styles.big}>
        <p className={styles.bigNumber}>
          <span className="sr-only">Target power </span><span key={power} className={styles.previewPower}>{power}</span><small>{ftp !== null ? ' W' : '% FTP'}</small>
        </p>
        <p className={styles.bigTarget}>{step ? stepLabel(step.kind) : ''}<br />{clock(left)} left in block</p>
      </div>
      <div className={`${styles.profile} ${styles.riding}`}>
        <CatalogProfile steps={workout.steps} idPrefix={`onboarding-ride-${workout.slug}`} className="h-full" label={`${workout.name} intensity profile`} />
        <i className={styles.playhead} style={{ left: `${(elapsed / Math.max(1, workout.durationSec)) * 100}%` }} aria-hidden="true" />
      </div>
      <p className={styles.explain}>
        Use a computer or Android phone with Chrome or Edge, or the desktop app. See live power, heart rate and cadence from the devices you connect. TempoBuilder saves those readings with your workout. A compatible trainer can hold your power targets in ERG mode.
      </p>
    </>
  );
}

function TimerPreview({ workout, ftp }: { workout: OnboardingWorkout; ftp: number | null }) {
  const { index, step, next, left } = usePreviewClock(workout);
  const pct = step ? (step.startPct + step.endPct) / 2 : 0;
  const progress = step ? 1 - left / Math.max(1, step.durationSec) : 0;
  return (
    <div className={`${styles.card} ${styles.timer}`}>
      <div className={styles.phone} aria-hidden="true">
        <div className={styles.phoneTop}><span>‹ Back</span><span>Beeps on</span></div>
        <div className={styles.phoneBlock}>Block {index + 1} of {workout.steps.length}{step ? `: ${stepLabel(step.kind)}` : ''}</div>
        <div className={styles.phoneClock}>{clock(left)}</div>
        <div className={styles.phoneTarget}>Target <b>{targetText(pct, ftp)}</b></div>
        <div className={styles.phoneBar}><i key={index} style={{ transform: `scaleX(${progress})` }} /></div>
        <div className={styles.phoneNext}>{next ? `Next: ${stepLabel(next.kind)}, ${clock(next.durationSec)}` : 'Last block'}</div>
        <div className={styles.phoneButtons}><span>Pause</span><span>Next block</span></div>
      </div>
      <div className={styles.explainColumn}>
        <h2>Block timer</h2>
        <p>Any phone or browser can follow the interval timings, for example on a bike without a smart trainer. It’s a clock with targets and optional beeps, and it doesn’t record sensor data.</p>
        <p>You mark the workout as done afterwards.</p>
      </div>
    </div>
  );
}
