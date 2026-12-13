'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ArrowRight, Bike, Bluetooth, Check, Heart, Laptop, RotateCw } from 'lucide-react';
import { BluetoothNotice } from '@/components/BluetoothNotice';
import { GetDesktopAppLink } from '@/components/RideAppLaunch';
import { ghostButtonClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { RideDeviceManager, type RideDeviceRole } from '@/lib/ride/bluetooth';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import { nextSetupStep, setupPath } from '@/lib/ride/setup-steps';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { useBluetoothBlocker } from '@/lib/ride/use-bluetooth-blocker';

const quiet = `${ghostButtonClassName('compact')} ride-quiet`;

const devices = [
  { role: 'trainer', title: 'Smart trainer', detail: 'Not paired', Icon: Bike },
  { role: 'heartRate', title: 'Heart-rate sensor', detail: 'Optional', Icon: Heart },
  { role: 'cadence', title: 'Cadence sensor', detail: 'Optional · many trainers send cadence already', Icon: RotateCw },
] as const;

export function TrainerSetup({ skip, serverBluetooth }: { skip: ReactNode; serverBluetooth: BluetoothBlocker | null }) {
  const [manager] = useState(() => new RideDeviceManager());
  const snapshot = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot);
  const [requesting, setRequesting] = useState<RideDeviceRole | null>(null);
  const trainer = usePairedTrainer();
  const browserBlocker = useBluetoothBlocker(serverBluetooth);
  const blocker = snapshot.blocker ?? browserBlocker;
  const finish = <Link href={setupPath(nextSetupStep('trainer'))} className={`${primaryButtonClassName} ride-action`}>{trainer ? 'Continue' : 'Finish setup'} <ArrowRight size={15} aria-hidden="true" /></Link>;

  useEffect(() => {
    manager.activate();
    return () => manager.dispose();
  }, [manager]);

  async function pair(role: RideDeviceRole, allDevices = false) {
    if (requesting) return;
    setRequesting(role);
    try {
      await manager.connect(role, { allDevices });
    } finally {
      setRequesting(null);
    }
  }

  // No browser on this device can pair (iPhone, iPad): say where pairing works and let setup finish here.
  if (browserBlocker?.otherDevice && !trainer) {
    return (
      <>
        <div className="ride-setup__panel ride-glass">
          <div className="ride-setup__device ride-setup__device--main ride-setup__elsewhere">
            <span className="ride-setup__device-icon"><Laptop size={22} strokeWidth={1.6} aria-hidden="true" /></span>
            <div className="min-w-0">
              <strong>Pair it on a computer</strong>
              <small>Your FTP, workouts and Strava connection are saved to your account, so they’re ready when you sign in there.</small>
            </div>
          </div>
          <div className="ride-setup__note">
            <Bluetooth size={16} aria-hidden="true" />
            <BluetoothNotice blocker={browserBlocker} />
          </div>
        </div>
        <div className="ride-setup__actions">{finish}</div>
      </>
    );
  }

  return (
    <>
      <div className="ride-setup__panel ride-glass">
        {devices.map(({ role, title, detail, Icon }) => {
          const state = snapshot[role];
          const main = role === 'trainer';
          const connected = state.status === 'connected';
          const remembered = main && trainer;
          const paired = connected || remembered;
          const pending = requesting === role || state.status === 'reconnecting';
          const primary = main && !paired;
          return (
            <div key={role} className={`ride-setup__device${main ? ' ride-setup__device--main' : ''}`} data-done={paired ? true : undefined}>
              <span className="ride-setup__device-icon"><Icon size={22} strokeWidth={1.6} aria-hidden="true" /></span>
              <div className="min-w-0">
                <strong>{connected ? state.name : remembered ? trainer.name : title}</strong>
                <small role="status">{pending ? (state.message ?? 'Pairing…') : state.message ?? (paired ? (main ? 'Paired on this device' : 'Connected for this setup') : detail)}</small>
                {state.offerAllDevices && !blocker ? <button type="button" className={quiet} onClick={() => void pair(role, true)}>Show all nearby devices</button> : null}
              </div>
              <div className="ride-setup__device-action">
                {blocker && paired ? <span className="ride-setup__paired"><Check size={14} aria-hidden="true" /> Paired</span> : (
                  <button type="button" aria-label={primary ? 'Pair trainer' : paired ? `Change ${title.toLowerCase()}` : `Pair ${title.toLowerCase()}`}
                    disabled={Boolean(blocker || requesting || pending)} onClick={() => void pair(role)}
                    className={primary ? `${primaryButtonClassName} ride-action` : `${secondaryButtonClassName} ride-setup__compact`}>
                    {primary ? <><Bluetooth size={15} aria-hidden="true" /> {pending ? 'Pairing…' : 'Pair trainer'}</> :
                      paired ? <><Check size={14} aria-hidden="true" /> {main ? 'Change' : 'Paired'}</> : 'Pair'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {blocker ? (
          <div className="ride-setup__note">
            <Bluetooth size={16} aria-hidden="true" />
            <div>
              <BluetoothNotice blocker={blocker} />
              {!blocker.fix?.includes('desktop app') ? <p>On a computer, try the <GetDesktopAppLink>desktop app</GetDesktopAppLink>.</p> : null}
            </div>
          </div>
        ) : (
          <p className="ride-setup__note"><Bluetooth size={16} aria-hidden="true" />
            <span>Bluetooth pairing works in Chrome and Edge, or in the <GetDesktopAppLink>TempoBuilder desktop app</GetDesktopAppLink>.</span>
          </p>
        )}
      </div>
      <div className="ride-setup__actions">
        {trainer ? finish : skip}
      </div>
    </>
  );
}
