'use client';

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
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
  summary: string;
  durationSec: number;
  averagePct: number;
  tss: number;
  steps: ProfileStep[];
};

export type OnboardingDay = { key: string; weekday: string; label: string; dayOfMonth: number; past: boolean; today: boolean };

type FollowMode = 'trainer' | 'timer';

const STEP_NAMES = ['Zones', 'First workout', 'Plan', 'Doing the workout'] as const;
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

/**
 * First-week onboarding: FTP, one public library ride, a day this week, and how to
 * follow a workout. Nothing is saved until Go to Home, which sends the choices the
 * person continued past to one transactional request. Skip setup sends none.
 */
export function OnboardingFlow({ initialFtp, workouts, days, weekLabel, destination }: {
  initialFtp: number;
  workouts: OnboardingWorkout[];
  days: OnboardingDay[];
  weekLabel: string;
  destination: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [ftp, setFtp] = useState(initialFtp);
  const [shownFtp, setShownFtp] = useState(initialFtp);
  const shownFtpRef = useRef(initialFtp);
  // Only choices the person continued past are saved.
  const [confirmedFtp, setConfirmedFtp] = useState<number | null>(null);
  const [workoutIndex, setWorkoutIndex] = useState(0);
  const [day, setDay] = useState<string | null>(null);
  const [confirmedPlan, setConfirmedPlan] = useState<{ slug: string; date: string } | null>(null);
  const [followMode, setFollowMode] = useState<FollowMode | null>(null);
  // Worked out from this browser once hydrated; the server render shows no badge.
  const recommended = useSyncExternalStore(subscribeToNothing, currentFollowMode, () => null);
  const [announcement, setAnnouncement] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const flipFrom = useRef<DOMRect | null>(null);
  const movedStep = useRef(false);

  const workout = workouts[workoutIndex] ?? workouts[0];
  const targetFtp = step === 0 ? ftp : confirmedFtp;
  const shownMode = followMode ?? recommended ?? 'trainer';
  const chosenDay = days.find((entry) => entry.key === day) ?? null;
  const plannedWorkout = confirmedPlan ? workouts.find((entry) => entry.slug === confirmedPlan.slug) ?? null : null;
  const plannedDay = confirmedPlan ? days.find((entry) => entry.key === confirmedPlan.date) ?? null : null;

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

  // The chosen workout flies from its profile (or its previous day) into the chosen day.
  useLayoutEffect(() => {
    const from = flipFrom.current;
    flipFrom.current = null;
    const pill = pillRef.current;
    if (!from || !pill || prefersReducedMotion() || typeof pill.animate !== 'function') return;
    const to = pill.getBoundingClientRect();
    if (!to.width || !to.height || !from.width || !from.height) return;
    pill.animate([
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0.4, transformOrigin: 'top left' },
      { transform: 'none', opacity: 1, transformOrigin: 'top left' },
    ], { duration: 750, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }, [day]);

  function go(next: number) {
    movedStep.current = true;
    setError('');
    setStep(Math.max(0, Math.min(LAST_STEP, next)));
  }

  function chooseDay(entry: OnboardingDay) {
    if (entry.past || !workout) return;
    flipFrom.current = (pillRef.current ?? profileRef.current)?.getBoundingClientRect() ?? null;
    setDay(entry.key);
    setAnnouncement(`${workout.name} on ${entry.label}.`);
  }

  function chooseWorkout(index: number) {
    setWorkoutIndex(index);
    if (confirmedPlan && confirmedPlan.slug !== workouts[index]?.slug) setConfirmedPlan(null);
  }

  function next() {
    if (step === 0) setConfirmedFtp(ftp);
    if (step === 2) {
      if (!day || !workout) return;
      setConfirmedPlan({ slug: workout.slug, date: day });
    }
    if (step === LAST_STEP) {
      void finish({ ftpWatts: confirmedFtp, plan: confirmedPlan });
      return;
    }
    go(step + 1);
  }

  /** Saves the given choices and onboardedAt in one request. Skip setup sends none. */
  async function finish(choices: { ftpWatts: number | null; plan: { slug: string; date: string } | null }) {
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

  const summary = [
    confirmedFtp !== null ? `FTP ${confirmedFtp} W` : null,
    plannedWorkout && plannedDay ? `${plannedWorkout.name} on ${plannedDay.label}` : null,
  ].filter(Boolean);
  const finishLabel = destination === '/athlete' ? 'Go to Home' : 'Continue';
  const averageTarget = workout ? (targetFtp !== null ? `${Math.round((workout.averagePct / 100) * targetFtp)} W` : `${Math.round(workout.averagePct)}% FTP`) : '';

  return (
    <main className={styles.app}>
      <section className={styles.guide} aria-labelledby="onboarding-heading">
        <div className={styles.top}>
          <BrandMark />
          <BrandName />
          <button type="button" className={styles.skip} onClick={() => void finish({ ftpWatts: null, plan: null })} disabled={saving}>Skip setup</button>
        </div>

        <ol className={styles.rail} aria-hidden="true">
          {STEP_NAMES.map((name, index) => <li key={name} data-state={index < step ? 'done' : index === step ? 'on' : 'next'} />)}
        </ol>

        <div className={styles.step} key={step}>
          <p className={styles.eyebrow}>{String(step + 1).padStart(2, '0')} / {String(STEP_NAMES.length).padStart(2, '0')} · {STEP_NAMES[step]}</p>
          <h1 id="onboarding-heading" ref={headingRef} tabIndex={-1} className={styles.heading}>
            {step === 0 ? 'Set your bike power.' : step === 1 ? 'Pick something to ride this week.' : step === 2 ? 'Put it on your week.' : 'How to follow your workout'}
          </h1>

          {step === 0 ? (
            <>
              <p className={styles.lead}>FTP is the power you can hold for about an hour. Workout targets set as a percentage of FTP use this number. Not sure? Make a guess. You can change it later in Profile, where you also set running pace and heart rate.</p>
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

          {step === 1 ? (
            <>
              <p className={styles.lead}>
                {confirmedFtp !== null
                  ? 'The watts are already set from your FTP. You can change every block later, or build your own workouts.'
                  : 'Targets show as a share of FTP until you set it in Profile. You can change every block later, or build your own workouts.'}
              </p>
              <div className={styles.choices}>
                {workouts.map((entry, index) => (
                  <button key={entry.slug} type="button" className={styles.choice} aria-pressed={index === workoutIndex} onClick={() => chooseWorkout(index)}>
                    <b>{entry.name}</b>
                    <span>{entry.summary}</span>
                    <em>{formatDuration(entry.durationSec)}</em>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <p className={styles.lead}>Choose a day. Your calendar runs Monday to Sunday, and today is highlighted.</p>
          ) : null}

          {step === 3 ? (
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
              {summary.length ? <p className={styles.summary}>{finishLabel} saves {summary.join(' and ')}.</p> : null}
            </>
          ) : null}
        </div>
      </section>

      <div className={styles.stage} data-step={step}>
        <div className={styles.grid} aria-hidden="true" />

        {step <= 1 ? (
          <div className={`${styles.card} ${step > 0 ? styles.dim : ''}`}>
            <h2 className={styles.cardTitle}><span>Power zones</span><b>{step === 0 || confirmedFtp !== null ? `${Math.round(step === 0 ? shownFtp : confirmedFtp ?? 0)} W` : 'FTP not set'}</b></h2>
            <div className={styles.zones}>
              {ZONES.map((zone) => {
                const meta = getTempoZoneMeta(zone);
                const value = step === 0 ? shownFtp : confirmedFtp;
                return (
                  <div key={zone} className={styles.zone} style={{ '--c': meta.solid } as React.CSSProperties}>
                    <div className={styles.zoneName}>{meta.label} · {meta.name}</div>
                    <div className={styles.zoneWatts}>
                      {zoneRange(zone, value)}<small>{value !== null ? ' W' : '%'}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {workout && (step <= 2 || shownMode === 'trainer') ? (
          <div ref={profileRef} className={`${styles.card} ${step === 0 || step === 2 ? styles.dim : ''}`}>
            {step === LAST_STEP ? (
              <TrainerPreview workout={workout} ftp={confirmedFtp} />
            ) : (
              <>
                <h2 className={styles.cardTitle}><span>{workout.name}</span><b>Workout profile</b></h2>
                <div className={styles.profile} key={workout.slug}>
                  <CatalogProfile steps={workout.steps} idPrefix={`onboarding-${workout.slug}`} className="h-full" label={`${workout.name} intensity profile`} />
                </div>
                <dl className={styles.meta}>
                  <div><dt>Duration</dt><dd>{formatDuration(workout.durationSec)}</dd></div>
                  <div><dt>Avg target</dt><dd>{averageTarget}</dd></div>
                  <div><dt>Load</dt><dd>{workout.tss}</dd></div>
                </dl>
              </>
            )}
          </div>
        ) : null}

        {step === 2 ? (
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>
              <span>{weekLabel}</span>
              <b>{chosenDay && workout ? `1 workout · ${formatDuration(workout.durationSec)}` : 'Nothing planned yet'}</b>
            </h2>
            <div className={styles.week} role="group" aria-label={`Days in ${weekLabel.replace(/ /g, ' ')}`}>
              {days.map((entry) => {
                const chosen = entry.key === day;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    className={styles.day}
                    data-today={entry.today || undefined}
                    disabled={entry.past}
                    aria-pressed={chosen}
                    aria-label={`${entry.label}${entry.today ? ', today' : ''}${entry.past ? ', already passed' : ''}${chosen && workout ? `, ${workout.name}` : ''}`}
                    onClick={() => chooseDay(entry)}
                  >
                    <span className={styles.dayName}><span>{entry.weekday}</span><b>{entry.dayOfMonth}</b></span>
                    {chosen && workout ? (
                      <div ref={pillRef} className={styles.pill} aria-hidden="true">
                        <span className={styles.pillTitle}>{workout.name}</span>
                        <CatalogProfile steps={workout.steps} idPrefix={`onboarding-day-${workout.slug}`} className="mt-1.5 h-[18px]" label={workout.name} />
                      </div>
                    ) : entry.past ? null : <div className={styles.ghost} />}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {step === LAST_STEP && shownMode === 'timer' && workout ? <TimerPreview workout={workout} ftp={confirmedFtp} /> : null}
      </div>

      <div className={styles.actions}>
        {error ? <p className={`${dangerTextClassName} mb-3`} role="alert">{error}</p> : null}
        <div className={styles.nav}>
          {step > 0 ? <button type="button" className={secondaryButtonClassName} onClick={() => go(step - 1)} disabled={saving}>Back</button> : null}
          <button type="button" className={`${primaryButtonClassName} ${styles.primary}`} onClick={next} disabled={saving || (step === 2 && !day)}>
            {step === LAST_STEP ? (saving ? 'Saving…' : finishLabel) : 'Continue'}
          </button>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">{announcement}</p>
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
        <div className={styles.phoneBlock}>Block {index + 1} of {workout.steps.length} · {step ? stepLabel(step.kind) : ''}</div>
        <div className={styles.phoneClock}>{clock(left)}</div>
        <div className={styles.phoneTarget}>Target <b>{targetText(pct, ftp)}</b></div>
        <div className={styles.phoneBar}><i key={index} style={{ transform: `scaleX(${progress})` }} /></div>
        <div className={styles.phoneNext}>{next ? `Next: ${stepLabel(next.kind)} · ${clock(next.durationSec)}` : 'Last block'}</div>
        <div className={styles.phoneButtons}><span>Pause</span><span>Next block</span></div>
      </div>
      <div className={styles.explainColumn}>
        <h2>Block timer</h2>
        <p>Any phone or browser can follow the interval timings, for example on a treadmill run. It’s a clock with targets and optional beeps, and it doesn’t record sensor data.</p>
        <p>You mark the workout as done afterwards.</p>
      </div>
    </div>
  );
}
