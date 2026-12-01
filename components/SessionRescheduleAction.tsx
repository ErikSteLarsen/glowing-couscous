'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { format } from 'date-fns';
import { AddDialogFrame } from '@/components/AddDialogFrame';
import { filterChipClassName } from '@/components/library/CollectionFilters';
import { DayPicker } from '@/components/tempobuilder/DayPicker';
import {
  dangerTextClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  successTextClassName,
} from '@/components/ui';
import { parseCalendarDay } from '@/lib/calendar-navigation';
import { addDayKeys, fromDayKey } from '@/lib/training-load';

type ActionProps = {
  sessionId: number;
  title: string;
  currentDay: string;
  today: string;
  /** Controlled from another control, such as a menu item; no trigger is rendered. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Takes over after a successful move (the Calendar shows the result itself); refreshes in place otherwise. */
  onMoved?: (day: string) => void;
};

type MoveResult = { ok: true } | { ok: false; error: string };

async function moveSession(sessionId: number, date: string): Promise<MoveResult> {
  try {
    const response = await fetch(`/api/athlete/planner/sessions/${sessionId}/schedule`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date }),
    });
    const payload: unknown = await response.json().catch(() => null);
    if (response.ok) return { ok: true };

    const error = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
      ? payload.error
      : 'Could not move this workout.';
    return { ok: false, error };
  } catch {
    return { ok: false, error: 'Could not reach TempoBuilder. Check your connection and try again.' };
  }
}

function formatDay(day: string) {
  return format(fromDayKey(day), 'EEE\u00A0d\u00A0MMM');
}

export function SessionRescheduleAction({ sessionId, title, currentDay, today, open, onOpenChange, onMoved }: ActionProps) {
  const router = useRouter();
  const tomorrow = addDayKeys(today, 1);
  // Today, or tomorrow when the workout is already on today.
  const suggestedDay = today === currentDay ? tomorrow : today;
  const [date, setDate] = useState(suggestedDay);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const quickDays = [
    { day: today, label: 'Today' },
    { day: tomorrow, label: 'Tomorrow' },
  ];

  // Each opening starts fresh on the suggested day.
  const [seenOpen, setSeenOpen] = useState(open);
  if (seenOpen !== open) {
    setSeenOpen(open);
    if (open) { setDate(suggestedDay); setError(''); }
  }

  async function moveTo(day: string) {
    if (day === currentDay) {
      setError('Choose a different day.');
      return;
    }

    setIsPending(true);
    setError('');
    const result = await moveSession(sessionId, day);
    setIsPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }

    onOpenChange(false);
    if (onMoved) {
      onMoved(day);
      return;
    }
    setNotice(`Moved ${title} to ${formatDay(day)}.`);
    router.refresh();
  }

  const canMove = Boolean(parseCalendarDay(date)) && date !== currentDay && !isPending;
  return (
    <>
      {notice ? <p role="status" className={successTextClassName}>{notice}</p> : null}
      {open ? (
        <AddDialogFrame
          size="compact"
          title="Move workout"
          description={<>“{title}” is on <span className="data">{formatDay(currentDay)}</span>. Its blocks and start time stay the same.</>}
          busy={isPending}
          onClose={() => onOpenChange(false)}
          footer={<>
            <button type="button" className={`${secondaryButtonClassName} max-md:min-h-11`} disabled={isPending} onClick={() => onOpenChange(false)}>Cancel</button>
            <button type="button" className={`${primaryButtonClassName} max-md:min-h-11`} disabled={!canMove} onClick={() => void moveTo(date)}>
              {isPending ? 'Moving…' : canMove ? `Move to ${formatDay(date)}` : 'Choose a new day'}
            </button>
          </>}
        >
          <div className="flex flex-col gap-4">
            <div role="group" aria-label="Quick days" className="flex flex-wrap gap-2">
              {quickDays.map(({ day, label }) => (
                <button key={day} type="button" aria-pressed={date === day} disabled={day === currentDay || isPending} onClick={() => { setDate(day); setError(''); }} className={filterChipClassName(date === day)}>
                  {label}<span className="data text-[12px] text-[var(--text-muted)]">{formatDay(day)}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <p aria-hidden="true" className="text-[13px] font-medium text-[var(--text-secondary)]">Or pick a day</p>
              <DayPicker
                label="Or pick a day"
                value={parseCalendarDay(date)}
                today={today}
                isDisabled={(day) => day === currentDay}
                disabled={isPending}
                onChange={(day) => { setDate(day); setError(''); }}
              />
              {parseCalendarDay(date) ? <p className="data text-sm text-[var(--text-secondary)]">{format(fromDayKey(date), 'EEEE\u00A0d\u00A0MMMM\u00A0yyyy')}</p> : null}
            </div>
            {date === currentDay ? <p className="text-[13px] text-[var(--text-muted)]">That is the day it is on now.</p> : null}
            <div role="alert" className="empty:hidden">{error ? <p className={dangerTextClassName}>{error}</p> : null}</div>
          </div>
        </AddDialogFrame>
      ) : null}
    </>
  );
}
