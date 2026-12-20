'use client';

import { useEffect, useRef, useState } from 'react';
import { Bike, Bluetooth, Check, Heart, RotateCw } from 'lucide-react';
import { BluetoothNotice } from '@/components/BluetoothNotice';
import { buttonFocusClassName, secondaryButtonClassName } from '@/components/ui';
import type { RideDeviceManager, RideDeviceRole, RideDeviceState, RideDevicesSnapshot } from '@/lib/ride/bluetooth';
import { usePairedTrainer } from '@/lib/ride/paired-trainer';
import type { BluetoothBlocker } from '@/lib/ride/bluetooth-support';

export const RIDE_DEVICE_ROLES = ['trainer', 'heartRate', 'cadence'] as const;
export const RIDE_DEVICE_LABEL: Record<RideDeviceRole, string> = {
  trainer: 'Trainer / power',
  heartRate: 'Heart rate',
  cadence: 'Cadence',
};

const DEVICE_ICON = { trainer: Bike, heartRate: Heart, cadence: RotateCw };

type DeviceControlsProps = {
  devices: RideDevicesSnapshot;
  manager: RideDeviceManager;
  blocker: BluetoothBlocker | null;
  notice: BluetoothBlocker | null;
};

function deviceColor(role: RideDeviceRole, state: RideDeviceState) {
  if (state.status !== 'connected') return 'text-[var(--text-muted)]';
  if (role !== 'trainer' || state.dataStatus === 'live') return 'text-[var(--status-success)]';
  return state.dataStatus === 'silent' ? 'text-[var(--status-warning)]' : 'text-[var(--text-muted)]';
}

function TrainerReading({ manager }: { manager: RideDeviceManager }) {
  const [{ powerWatts, cadenceRpm }, setReading] = useState(() => manager.getReading());
  useEffect(() => {
    const timer = window.setInterval(() => setReading(manager.getReading()), 1000);
    return () => window.clearInterval(timer);
  }, [manager]);

  return (
    <p className="text-sm tabular-nums text-[var(--text)]">
      Live{powerWatts !== null && `, ${Math.round(powerWatts)} W`}
      {cadenceRpm !== null && `, ${Math.round(cadenceRpm)} rpm`}
    </p>
  );
}

function RideDeviceRow({ role, state, manager, tile }: {
  role: RideDeviceRole;
  state: RideDeviceState;
  manager: RideDeviceManager;
  tile: boolean;
}) {
  const actionRef = useRef<HTMLButtonElement>(null);
  const trainer = usePairedTrainer();
  const label = RIDE_DEVICE_LABEL[role];
  const Icon = DEVICE_ICON[role];
  const connected = state.status === 'connected';
  const idle = state.status === 'disconnected' || state.status === 'error';
  const action = idle ? 'Connect' : 'Disconnect';
  const status = state.status === 'connecting' ? 'Connecting…'
    : state.status === 'reconnecting' ? 'Reconnecting…'
      : state.status === 'error' ? 'Connection failed' : null;

  return (
    <li className={`py-2 ${tile ? 'sm:flex sm:min-h-32 sm:flex-col sm:rounded-lg sm:border sm:border-[var(--border)] sm:p-3' : ''}`}>
      <div className={`flex items-center gap-2.5 ${tile ? 'sm:grid sm:flex-1 sm:grid-cols-[auto_minmax(0,1fr)] sm:content-between sm:items-start' : ''}`}>
        <Icon aria-hidden="true" size={17} strokeWidth={1.7} className={`shrink-0 ${tile ? 'sm:mt-0.5' : ''} ${deviceColor(role, state)}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-[var(--text)]">
            {label}{role === 'cadence' && idle ? <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">Optional</span> : null}
          </p>
          <p role="status" className="wrap-break-word text-[13px] text-[var(--text-secondary)]">
            {connected ? (
              <>
                {(role !== 'trainer' || state.dataStatus === 'live') && <Check aria-hidden="true" size={13} className="mr-1 inline align-[-2px] text-[var(--status-success)]" />}
                {state.name ? <><span className="sr-only">Connected: </span>{state.name}</> : 'Connected'}
                {state.protocol === 'cycling-power' ? ', power only' : null}
                {role === 'trainer' && state.dataStatus !== 'live' && (
                  <span className={`block ${deviceColor(role, state)}`}>
                    {state.dataStatus === 'silent' ? 'No trainer power received.' : 'Pedal to check trainer data.'}
                  </span>
                )}
              </>
            ) : state.message ?? status}
          </p>
          {connected && role === 'trainer' && state.dataStatus === 'live' && <TrainerReading manager={manager} />}
          {role === "trainer" && idle && trainer ? <p className="break-words text-xs text-[var(--text-muted)]">Last used: {trainer.name}</p> : null}
          {role === 'cadence' && idle ? <p className="text-xs text-[var(--text-muted)]">Your trainer may send this</p> : null}
        </div>
        <button ref={actionRef} type="button" className={`${secondaryButtonClassName} max-md:min-h-11 shrink-0 !px-3 ${tile ? 'sm:col-span-2 sm:w-full' : ''}`} aria-label={`${action} ${label.toLowerCase()}`} onClick={() => {
          if (idle) void manager.connect(role);
          else manager.disconnect(role);
        }}>{action}</button>
      </div>
      {connected && role === 'trainer' && state.dataStatus === 'silent' && (
        <button type="button" className={`${secondaryButtonClassName} mt-2 ml-7 ${tile ? 'sm:ml-0' : ''}`} onClick={() => {
          actionRef.current?.focus();
          void manager.reconnectTrainer();
        }}>Reconnect trainer</button>
      )}
      {idle && state.offerAllDevices ? (
        <p className={`mt-1 ml-7 flex flex-wrap items-center gap-x-1 text-[13px] text-[var(--text-secondary)] ${tile ? 'sm:ml-0' : ''}`}>
          Not in the list?
          <button type="button" className={`inline-flex min-h-11 items-center rounded underline underline-offset-2 hover:text-[var(--text)] ${buttonFocusClassName}`} aria-label={`Show all devices for ${label.toLowerCase()}`} onClick={() => {
            // Pairing removes this button. The row action stays available.
            actionRef.current?.focus();
            void manager.connect(role, { allDevices: true });
          }}>Show all devices</button>
        </p>
      ) : null}
    </li>
  );
}

export function RideDeviceControls({ devices, manager, blocker, notice, issuesOnly = false, tiles = false }: DeviceControlsProps & {
  issuesOnly?: boolean;
  /** Side by side from `sm`, as the ride setup shows them. */
  tiles?: boolean;
}) {
  const roles = RIDE_DEVICE_ROLES.filter((role) => !issuesOnly || devices[role].status === 'reconnecting'
    || devices[role].status === 'error' || (role === 'trainer' && devices.trainer.status === 'connected' && devices.trainer.dataStatus === 'silent'));
  if (issuesOnly && !roles.length) return null;
  return (
    <>
      <div role="status">
        {notice ? <BluetoothNotice blocker={notice} live={false} className="mt-3" /> : null}
      </div>
      {blocker ? null : (
        <ul className={`mt-3 divide-y divide-[var(--border)] border-y border-[var(--border)] ${tiles ? 'sm:grid sm:grid-cols-3 sm:gap-2 sm:divide-y-0 sm:border-y-0' : ''}`}>
          {roles.map((role) => (
            <RideDeviceRow key={role} role={role} state={devices[role]} manager={manager} tile={tiles} />
          ))}
        </ul>
      )}
    </>
  );
}

export function RideDeviceStatusButton({ devices, onOpen, compact = false }: {
  devices: RideDevicesSnapshot;
  onOpen: () => void;
  compact?: boolean;
}) {
  const connected = RIDE_DEVICE_ROLES.filter((role) => devices[role].status === 'connected');
  const details = connected.map((role) => {
    const name = devices[role].name;
    const label = name ? `${RIDE_DEVICE_LABEL[role]}: ${name}` : RIDE_DEVICE_LABEL[role];
    if (role !== 'trainer') return label;
    const health = devices.trainer.dataStatus;
    return `${label} (${health === 'live' ? 'live' : health === 'silent' ? 'no power' : 'waiting for power'})`;
  }).join(', ');
  return (
    <>
      <button
        type="button"
        aria-label={details ? `Devices: ${details}` : 'Connect devices'}
        aria-haspopup="dialog"
        title={details || 'Connect devices'}
        className={`inline-flex items-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--raised)] hover:text-[var(--text)] ${compact ? 'min-h-11 min-w-11 shrink-0 justify-center gap-1.5 px-1 text-[12px]' : 'min-h-10 max-md:min-h-11 min-w-0 gap-x-3 border border-[var(--border-strong)] px-3 py-1.5 text-[13px]'} ${buttonFocusClassName}`}
        onClick={onOpen}
      >
        {compact ? (
          <span aria-hidden="true" className="hidden items-center gap-1 max-[374px]:inline-flex">
            <Bluetooth size={14} strokeWidth={1.8} className={connected.length ? deviceColor(connected[0], devices[connected[0]]) : undefined} />
            {connected.length || null}
          </span>
        ) : null}
        <span className={`flex min-w-0 items-center ${compact ? 'gap-1.5 max-[374px]:hidden' : 'gap-3'}`}>
          {connected.length ? connected.map((role) => {
            const Icon = DEVICE_ICON[role];
            return (
              <span key={role} className="inline-flex min-w-0 items-center gap-1.5">
                <Icon aria-hidden="true" size={compact ? 14 : 16} strokeWidth={1.8} className={`shrink-0 ${deviceColor(role, devices[role])}`} />
                {compact ? null : <span className="max-w-24 truncate max-xl:hidden">{devices[role].name ?? RIDE_DEVICE_LABEL[role]}</span>}
              </span>
            );
          }) : (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <Bluetooth aria-hidden="true" size={compact ? 13 : 16} strokeWidth={1.8} />
              <span className={compact ? 'max-[430px]:hidden' : 'xl:hidden'}>Devices</span>
              {!compact && <span className="max-xl:hidden">Connect devices</span>}
            </span>
          )}
        </span>
      </button>
      <span role="status" className="sr-only">{details ? `Connected devices: ${details}` : 'No devices connected.'}</span>
    </>
  );
}
