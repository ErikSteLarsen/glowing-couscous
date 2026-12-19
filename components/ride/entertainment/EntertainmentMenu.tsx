'use client';

import { Bike, Clapperboard, Gauge } from 'lucide-react';
import { RideMenu } from '../RideMenu';
import type { EntertainmentMode } from './types';

type Choice = EntertainmentMode | 'off';

const CHOICES = [
  { id: 'off', label: 'Data only', Icon: Gauge },
  { id: 'course', label: 'Ride a course', Icon: Bike },
  { id: 'youtube', label: 'YouTube', Icon: Clapperboard },
] as const;

export function EntertainmentMenu({ value, phone, ...props }: {
  value: Choice;
  phone: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (choice: Choice) => void;
}) {
  return (
    <RideMenu<Choice>
      label="View"
      shortcut="V"
      value={value}
      choices={phone ? CHOICES.filter(choice => choice.id !== 'youtube') : CHOICES}
      align={phone ? 'end' : 'start'}
      reset={!phone && value !== 'off' ? { label: 'Back to data only', value: 'off' } : undefined}
      {...props}
    />
  );
}
