'use client';

import { Bike, Clapperboard, Gauge } from 'lucide-react';
import { RideMenu } from '../RideMenu';
import type { EntertainmentMode } from './types';

export type ViewChoice = EntertainmentMode | 'off';

export const VIEW_CHOICES = [
  { id: 'off', label: 'Data only', Icon: Gauge },
  { id: 'course', label: 'Ride a course', Icon: Bike },
  { id: 'youtube', label: 'YouTube', Icon: Clapperboard },
] as const;
export const PHONE_VIEW_CHOICES = VIEW_CHOICES.filter(choice => choice.id !== 'youtube');

export function EntertainmentMenu({ value, phone, ...props }: {
  value: ViewChoice;
  phone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (choice: ViewChoice) => void;
}) {
  return (
    <RideMenu<ViewChoice>
      label="View"
      shortcut="V"
      value={value}
      choices={phone ? PHONE_VIEW_CHOICES : VIEW_CHOICES}
      align={phone ? 'end' : 'start'}
      reset={!phone && value !== 'off' ? { label: 'Back to data only', value: 'off' } : undefined}
      {...props}
    />
  );
}
