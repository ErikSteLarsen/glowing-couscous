'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { addMonths, format, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { buttonFocusClassName, iconButtonClassName } from '@/components/ui';
import { getCalendarRange } from '@/lib/calendar-navigation';
import { addDayKeys, fromDayKey, toDayKey, weekStartOf } from '@/lib/training-load';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const monthOf = (day: string) => toDayKey(startOfMonth(fromDayKey(day)));
const shiftMonth = (day: string, months: number) => toDayKey(addMonths(fromDayKey(day), months));

const DAY_KEYS: Record<string, (day: string) => string> = {
  ArrowLeft: (day) => addDayKeys(day, -1),
  ArrowRight: (day) => addDayKeys(day, 1),
  ArrowUp: (day) => addDayKeys(day, -7),
  ArrowDown: (day) => addDayKeys(day, 7),
  Home: (day) => weekStartOf(day),
  End: (day) => addDayKeys(weekStartOf(day), 6),
  PageUp: (day) => shiftMonth(day, -1),
  PageDown: (day) => shiftMonth(day, 1),
};

/**
 * A month of days, Monday first like the Calendar (a native date field follows
 * the browser's locale instead). One tab stop: arrow keys move a day or a week,
 * Home and End go to the week's ends, Page Up and Page Down change month.
 */
export function DayPicker({
  label,
  value,
  today,
  onChange,
  isDisabled,
  disabled = false,
}: {
  label: string;
  value: string | null;
  today: string;
  onChange: (day: string) => void;
  /** Days that cannot be chosen, such as the day a workout is already on. */
  isDisabled?: (day: string) => boolean;
  disabled?: boolean;
}) {
  const headingId = useId();
  const gridRef = useRef<HTMLDivElement>(null);
  const [focusDay, setFocusDay] = useState(value ?? today);
  const month = monthOf(focusDay);
  const { start, end } = getCalendarRange('month', month);
  const days: string[] = [];
  for (let day = start; day <= end; day = addDayKeys(day, 1)) days.push(day);

  function moveFocus(next: string) {
    setFocusDay(next);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus());
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = DAY_KEYS[event.key];
    if (!step) return;
    event.preventDefault();
    moveFocus(step(focusDay));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={disabled} aria-label={`Previous month, ${format(fromDayKey(shiftMonth(month, -1)), 'MMMM yyyy')}`} onClick={() => setFocusDay(shiftMonth(month, -1))} className={`${iconButtonClassName} max-md:size-11`}>
          <ChevronLeft aria-hidden="true" size={18} strokeWidth={1.8} />
        </button>
        <p id={headingId} aria-live="polite" className="data text-sm font-medium text-[var(--text)]">{format(fromDayKey(month), 'MMMM yyyy')}</p>
        <button type="button" disabled={disabled} aria-label={`Next month, ${format(fromDayKey(shiftMonth(month, 1)), 'MMMM yyyy')}`} onClick={() => setFocusDay(shiftMonth(month, 1))} className={`${iconButtonClassName} max-md:size-11`}>
          <ChevronRight aria-hidden="true" size={18} strokeWidth={1.8} />
        </button>
      </div>
      <div role="group" aria-label={label} aria-describedby={headingId} ref={gridRef} onKeyDown={onKeyDown} className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map((name) => (
          <span key={name} aria-hidden="true" className="pb-1 text-center text-xs font-medium text-[var(--text-muted)]">{name}</span>
        ))}
        {days.map((day) => {
          const selected = day === value;
          const inMonth = monthOf(day) === month;
          const unavailable = isDisabled?.(day) ?? false;
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              tabIndex={day === focusDay ? 0 : -1}
              aria-pressed={selected}
              aria-current={day === today ? 'date' : undefined}
              aria-label={`${format(fromDayKey(day), 'EEEE d MMMM yyyy')}${day === today ? ', today' : ''}${unavailable ? ', unavailable' : ''}`}
              aria-disabled={unavailable || undefined}
              disabled={disabled}
              onClick={() => {
                setFocusDay(day);
                if (!unavailable) onChange(day);
              }}
              className={`data flex min-h-10 items-center justify-center rounded-lg text-sm transition-colors max-md:min-h-11 ${buttonFocusClassName} ${
                selected
                  ? 'bg-[var(--brand)] font-medium text-[var(--signal-ink)]'
                  : unavailable
                    ? 'cursor-not-allowed text-[var(--text-muted)] line-through'
                    : `control-hover:bg-[var(--raised)] ${inMonth ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'}`
              } ${day === today && !selected ? 'font-medium underline decoration-[var(--brand)] decoration-2 underline-offset-4' : ''}`}
            >
              {format(fromDayKey(day), 'd')}
            </button>
          );
        })}
      </div>
    </div>
  );
}
