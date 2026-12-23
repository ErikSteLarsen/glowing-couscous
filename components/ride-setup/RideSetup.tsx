'use client';

import Link from 'next/link';
import { StravaConnectButton, StravaPlacesCount, stravaIsFull } from '@/components/StravaConnectButton';
import type { StravaPlaces } from '@/lib/strava-service';
import type { ActivityTrace } from '@/lib/activity-review';
import { ArrowRight, Check, ExternalLink, Upload, X } from 'lucide-react';
import { ActivityCardTrace } from '@/components/ActivityCardTrace';
import { WorkspaceBrand } from '@/components/WorkspaceBrand';
import { buttonFocusClassName, ghostButtonClassName, primaryButtonClassName } from '@/components/ui';
import { RidgeField } from '@/components/welcome/RidgeField';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import { nextSetupStep, setupCompletion, setupFlow, setupPath, type SetupPage } from '@/lib/ride/setup-steps';
import type { TogetherSettings } from '@/lib/ride-together/settings';
import type { PerformanceProfile } from '@/lib/performance-profile';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { useBluetoothBlocker } from '@/lib/ride/use-bluetooth-blocker';
import { FtpSetup } from './FtpSetup';
import { OnlineSetup } from './OnlineSetup';
import { TrainerSetup } from './TrainerSetup';

const quiet = `${ghostButtonClassName('default')} ride-quiet min-w-11`;
const primary = `${primaryButtonClassName} ride-action`;

const copy = {
  trainer: ['Pair your smart trainer'],
  ftp: ['Set your FTP', 'Your functional threshold power. Workouts scale every block to it, and your power zones come from it.'],
  strava: ['Connect Strava', 'Optional. Send your rides to Strava. Tempo keeps every ride either way.'],
  online: ['Ride online or offline', 'Online, you see others on your route and can ride together. You can change this any time.'],
  done: ['All set', 'You can change any of these later.'],
} as const;

export function RideSetup({ step, profile, revision, strava, stravaResult, rampHref, serverBluetooth, together }: {
  /** Null where riding online doesn't exist. */
  together: { settings: TogetherSettings; chosen: boolean; suggestedName: string } | null;
  step: SetupPage;
  profile: PerformanceProfile;
  revision: string;
  strava: { connected: boolean; athleteName: string | null; places: StravaPlaces };
  stravaResult: string | null;
  rampHref: string | null;
  serverBluetooth: BluetoothBlocker | null;
}) {
  const trainer = usePairedTrainer();
  const pairElsewhere = Boolean(useBluetoothBlocker(serverBluetooth)?.otherDevice);
  const ftp = profile.cycling.ftpWatts;
  const online = together !== null;
  const setupSteps = setupFlow(online);
  const completed = { ...setupCompletion(Boolean(trainer), ftp, strava.connected), online: together?.chosen === true };
  const stepIndex = setupSteps.findIndex(({ id }) => id === step);
  const [title, lede] = copy[step];
  const skip = step !== 'done' ? <Link href={setupPath(nextSetupStep(step, online))} className={`${quiet} ride-setup__skip`}>Skip for now</Link> : null;

  return (
    <div className="ride-setup">
      <a href="#setup-main" className="sr-only z-50 rounded-lg bg-[var(--brand)] px-3 py-2 text-sm text-[var(--signal-ink)] focus:not-sr-only focus:fixed focus:left-3 focus:top-3">Skip to content</a>
      <header className="app-chrome ride-setup__bar">
        <WorkspaceBrand />
        <nav aria-label="Setup steps">
          <ol className="ride-setup__progress">
            {setupSteps.map(({ id, label }, index) => (
              <li key={id} data-done={completed[id] || undefined}>
                <Link href={setupPath(id)} aria-label={completed[id] ? `${label}, done` : label} aria-current={step === id ? 'step' : undefined} className={buttonFocusClassName}>
                  <b aria-hidden="true">{completed[id] ? <Check size={13} strokeWidth={2.4} /> : index + 1}</b>
                  <span>{label}</span>{completed[id] ? <span className="sr-only"> (done)</span> : null}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <Link href="/athlete" aria-label="Close setup and go back to Ride" className={`ride-setup__close ${buttonFocusClassName}`}>
          <X size={16} aria-hidden="true" />
        </Link>
      </header>

      <main id="setup-main" tabIndex={-1} className="ride-hero ride-setup__hero outline-none">
        <RidgeField placement="hero" />
        <div className="ride-setup__wrap">
          <p className="ride-eyebrow">
            {stepIndex < 0 ? 'Setup' : `Step ${stepIndex + 1} of ${setupSteps.length}: ${setupSteps[stepIndex].label}`}
            {step === 'trainer' ? ' (optional)' : null}
          </p>
          <h1>{title}</h1>
          {lede ? <p className="ride-lede">{lede}</p> : null}
          {step === 'trainer' ? <TrainerSetup skip={skip} serverBluetooth={serverBluetooth} /> : null}
          {step === 'ftp' ? <FtpSetup profile={profile} revision={revision} rampHref={rampHref} skip={skip} next={nextSetupStep('ftp', online)} /> : null}
          {step === 'online' && together ? <OnlineSetup {...together} next={nextSetupStep('online', true)} skip={skip} /> : null}
          {step === 'strava' ? <StravaSetup connected={strava.connected} name={strava.athleteName} places={strava.places} result={stravaResult} skip={skip} /> : null}
          {step === 'done' ? (
            <>
              <ul className="ride-setup__panel ride-setup__summary ride-glass">
                {setupSteps.map(({ id, label }, index) => (
                  <li key={id} className="ride-setup__device" data-done={completed[id] || undefined}>
                    <span className="ride-setup__device-icon" aria-hidden="true">{completed[id] ? <Check size={18} /> : index + 1}</span>
                    <div><strong>{label}</strong><small>{id === 'trainer' ? trainer?.name ?? (pairElsewhere ? 'Pair on a computer' : 'Not paired') : id === 'ftp' ? (ftp === null ? 'Not set' : `${ftp} W`) : id === 'online' ? (together?.settings.enabled ? `Online as ${together.settings.alias}` : 'Offline') : strava.connected ? 'Connected' : 'Not connected'}</small></div>
                    <Link href={setupPath(id)} className={quiet} aria-label={`Change ${label}`}>Change</Link>
                  </li>
                ))}
              </ul>
              <div className="ride-setup__actions">
                <Link href="/athlete" className={primary}>Go ride <ArrowRight size={15} aria-hidden="true" /></Link>
              </div>
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

const examplePower = [120, 124, 122, 114, 102, 102, 108, 111, 140, 148, 138, 130, 115, 120, 109, 110, 124, 129, 144, 150, 141, 125, 119, 100];
const exampleTrace: ActivityTrace = { version: 1, durationSec: 1440, power: examplePower, heartRate: null, averagePowerWatts: 124, averageHeartRateBpm: null, bucketSec: 60 };

function StravaSetup({ connected, name, places, result, skip }: { connected: boolean; name: string | null; places: StravaPlaces; result: string | null; skip: React.ReactNode }) {
  return (
    <>
      <div className="ride-setup__panel ride-glass">
        {connected ? (
          <div className="ride-setup__device ride-setup__device--main" data-done>
            <span className="ride-setup__device-icon"><Check size={22} aria-hidden="true" /></span>
            <div><strong>Strava connected</strong>{name ? <small>{name}</small> : null}</div>
          </div>
        ) : (
          <div className="ride-setup__flow">
            <div className="ride-setup__flow-title"><strong>Free ride</strong><span>Example</span></div>
            <div aria-hidden="true"><ActivityCardTrace trace={exampleTrace} bands={[{ startSec: 0, endSec: 1440, title: 'Free ride', sessionId: null }]}
              ftpWatts={175} label="Example ride" /></div>
            <ol aria-label="Upload steps">
              <li><Upload size={12} aria-hidden="true" /> Upload</li>
              <li><ArrowRight className="ride-setup__flow-arrow" size={12} aria-hidden="true" /> Processing</li>
              <li><ArrowRight className="ride-setup__flow-arrow" size={12} aria-hidden="true" /> On Strava <ExternalLink size={12} aria-hidden="true" /></li>
            </ol>
          </div>
        )}
        <ul className="ride-setup__benefits">
          <li><Check size={16} aria-hidden="true" /> Upload when you save a ride, or later from Activities</li>
          <li><Check size={16} aria-hidden="true" /> Tempo only uploads rides. It never reads your Strava activities.</li>
          <li><Check size={16} aria-hidden="true" /> <Link href="/settings#connections" className={`underline underline-offset-4 ${buttonFocusClassName}`}>Disconnect any time in Settings</Link></li>
        </ul>
        <StravaPlacesCount places={places} connected={connected} className="px-2 pb-2" />
      </div>
      {result && !connected ? (
        <p role="status" className="text-sm text-[var(--status-warning)]">
          {result === 'cancelled' ? 'Connection cancelled. You can try again any time.' :
            result === 'error:account-linked' ? 'That Strava account is already connected to another Tempo account.' :
            result === 'error:full' ? 'Every Strava place is taken right now. Skip this step and connect later in Settings.' :
            'Could not connect Strava. Try again, or skip for now.'}
        </p>
      ) : null}
      <div className="ride-setup__actions">
        {connected ? <Link href={setupPath(nextSetupStep('strava'))} className={primary}>Continue <ArrowRight size={15} aria-hidden="true" /></Link> : null}
        {connected || stravaIsFull(places) ? null : <StravaConnectButton href="/api/strava/connect?returnTo=setup" className="strava-connect-full-mobile" />}
        {connected ? null : skip}
      </div>
    </>
  );
}
