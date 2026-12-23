'use client';

import type { RefObject } from 'react';
import { ArrowLeftRight, Bluetooth, Check, Maximize, Minimize, Play, Settings, SkipForward } from 'lucide-react';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/tempo/Menu';
import type { RideDevicesSnapshot } from '@/lib/ride/bluetooth';
import { RIDE_DEVICE_ROLES } from './RideDevices';
import { RideMoreIcon, rideMoreButtonClassName, type RideHeaderControl } from './RideHeaderRow';
import { VIEW_CHOICES, type ViewChoice } from './entertainment/EntertainmentMenu';
import { TogetherActions } from './together/TogetherActions';
import type { RideTogether } from './together/use-ride-together';

type Choices<Value extends string> = { value: Value; onChoose: (choice: Value) => void };

/** The ride header's hamburger menu: every control that no longer fits on the row, in the row's order. */
export function RideMoreMenu<TrainerMode extends string>({
  buttonRef, open, onOpenChange, collapsed, trainer, view, devices, onDevices, onSettings,
  freeRiding, onPickWorkout, onEndWorkout, fullscreen, onFullscreen, together,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collapsed: readonly RideHeaderControl[];
  trainer: Choices<TrainerMode> & { choices: ReadonlyArray<{ id: TrainerMode; label: string }> };
  view: Choices<ViewChoice>;
  devices: RideDevicesSnapshot;
  onDevices: () => void;
  onSettings: () => void;
  freeRiding: boolean;
  onPickWorkout: () => void;
  onEndWorkout: () => void;
  fullscreen: boolean;
  onFullscreen: () => void;
  /** The connection to other riders, while there is one. */
  together: RideTogether | null;
}) {
  const has = (id: RideHeaderControl) => collapsed.includes(id);
  // Dialogs return focus to what was focused when they opened; the menu item is gone by then.
  const openDialog = (show: () => void) => () => {
    buttonRef.current?.focus();
    show();
  };
  const connected = RIDE_DEVICE_ROLES.filter((role) => devices[role].status === 'connected').length;
  const check = <Check aria-hidden="true" size={16} strokeWidth={2} className="ml-auto" />;
  const icon = { 'aria-hidden': true, size: 16, strokeWidth: 1.7 } as const;

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <MenuTrigger ref={buttonRef} aria-label="More ride controls" title="More ride controls" className={rideMoreButtonClassName}>
        <RideMoreIcon />
      </MenuTrigger>
      <MenuContent align="end" aria-label="More ride controls">
        {has('trainer') ? <>
          {trainer.choices.map(({ id, label }) => (
            <MenuItem key={id} onSelect={() => trainer.onChoose(id)}>Trainer: {label}{id === trainer.value ? <><span className="sr-only"> (selected)</span>{check}</> : null}</MenuItem>
          ))}
          <MenuSeparator />
        </> : null}
        {has('devices') ? <MenuItem onSelect={openDialog(onDevices)}><Bluetooth {...icon} />{connected ? `Devices (${connected} connected)` : 'Connect devices'}</MenuItem> : null}
        {has('view') ? <>
          {VIEW_CHOICES.map(({ id, label, Icon }) => (
            <MenuItem key={id} onSelect={() => view.onChoose(id)}><Icon {...icon} />{label}{id === view.value ? <><span className="sr-only"> (selected)</span>{check}</> : null}</MenuItem>
          ))}
          <MenuSeparator />
        </> : null}
        {has('switch') ? <MenuItem onSelect={openDialog(onPickWorkout)}><ArrowLeftRight {...icon} />Switch workout</MenuItem> : null}
        {has('workout') ? freeRiding
          ? <MenuItem onSelect={openDialog(onPickWorkout)}><Play {...icon} />Start workout</MenuItem>
          : <MenuItem onSelect={onEndWorkout}><SkipForward {...icon} />End workout</MenuItem> : null}
        {has('fullscreen') ? <MenuItem onSelect={onFullscreen}>{fullscreen ? <Minimize {...icon} /> : <Maximize {...icon} />}{fullscreen ? 'Exit full screen' : 'Full screen'}</MenuItem> : null}
        {has('settings') ? <MenuItem onSelect={openDialog(onSettings)}><Settings {...icon} />Settings</MenuItem> : null}
        {together ? <TogetherActions together={together} separated={collapsed.length > 0}>
          {(label, run, Icon) => <MenuItem key={label} onSelect={run}><Icon {...icon} />{label}</MenuItem>}
        </TogetherActions> : null}
      </MenuContent>
    </Menu>
  );
}
