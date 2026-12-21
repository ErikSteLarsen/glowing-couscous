'use client';

import { Menu, MenuContent, MenuItem, MenuTrigger } from '@/components/tempobuilder/Menu';
import type { ReactNode, RefObject } from 'react';
import { ArrowDownUp, Check, SlidersHorizontal, X } from 'lucide-react';
import {
  buttonFocusClassName, formLabelClassName, ghostButtonClassName, iconButtonClassName,
  nativeDialogClassName, secondaryButtonClassName,
} from '@/components/ui';

/**
 * Parts of the shared Workouts filters (see `CollectionControls`): the Filters
 * button beside search (icon only on phones), active filters as removable chips,
 * a sort menu and a dialog of chip groups.
 */
const filterChipClassName = (selected: boolean) => `inline-flex min-h-8 max-[360px]:px-2 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors max-md:min-h-11 ${buttonFocusClassName} ${
  selected
    ? 'border-[var(--brand)] bg-[var(--brand-tint)] text-[var(--text)] hover:bg-[var(--selection)]'
    : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--raised)] hover:text-[var(--text)]'
}`;

export function FiltersButton({ activeCount, onOpen }: { activeCount: number; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={activeCount ? `Filters, ${activeCount} active` : 'Filters'}
      className={`${secondaryButtonClassName} relative shrink-0 max-md:min-h-11 max-sm:w-11 max-sm:px-0`}
      onClick={onOpen}
    >
      <SlidersHorizontal aria-hidden="true" size={16} strokeWidth={1.6} />
      <span aria-hidden="true" className="max-sm:hidden">Filters</span>
      {activeCount ? <span aria-hidden="true" className="data inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--brand)] px-1.5 text-[12px] font-semibold leading-5 text-[var(--signal-ink)] max-sm:absolute max-sm:-right-1.5 max-sm:-top-1.5">{activeCount}</span> : null}
    </button>
  );
}

export function ActiveFilterChips({ chips }: { chips: { key: string; label: string; onRemove: () => void }[] }) {
  if (!chips.length) return null;
  return (
    <ul aria-label="Active filters" className="flex flex-wrap gap-2 max-[360px]:gap-1.5">
      {chips.map((chip) => (
        <li key={chip.key}>
          <button type="button" aria-label={`Remove ${chip.label} filter`} className={filterChipClassName(true)} onClick={chip.onRemove}>
            {chip.label}<X aria-hidden="true" size={13} strokeWidth={1.8} className="text-[var(--text-muted)]" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function FilterChipGroup<T extends string>({ legend, options, selected, onToggle }: {
  legend: string;
  options: readonly { id: T; label: string; count?: number }[];
  selected: readonly T[];
  onToggle: (id: T) => void;
}) {
  return (
    <fieldset className="flex shrink-0 flex-col">
      <legend className={`${formLabelClassName} mb-2.5`}>{legend}</legend>
      <div className="flex flex-wrap gap-2 max-[360px]:gap-1.5">
        {options.map((option) => (
          <button key={option.id} type="button" aria-pressed={selected.includes(option.id)} className={filterChipClassName(selected.includes(option.id))} onClick={() => onToggle(option.id)}>
            {option.label}{option.count === undefined ? null : <span className="data min-w-[2ch] text-center text-[12px] text-[var(--text-muted)]">{option.count}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function SortMenu<T extends string>({ value, options, onChange, menuLabel = 'Sort workouts' }: { menuLabel?: string; value: T; options: readonly { id: T; label: string }[]; onChange: (value: T) => void }) {
  const label = options.find((option) => option.id === value)?.label;
  return (
    <Menu>
      <MenuTrigger aria-label={`Sort: ${label}`} className={`${secondaryButtonClassName} max-md:min-h-11`}>
        <ArrowDownUp aria-hidden="true" size={16} strokeWidth={1.6} />
        {label}
      </MenuTrigger>
      <MenuContent align="start" aria-label={menuLabel}>
        {options.map((option) => (
          <MenuItem key={option.id} aria-current={option.id === value} onSelect={() => onChange(option.id)}>
            {option.label}
            {option.id === value ? <Check aria-hidden="true" size={16} className="ml-auto" /> : null}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

export function FiltersDialog({ dialogRef, titleId, resultCount, total, clearDisabled, onClear, children }: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  titleId: string;
  resultCount: number;
  total: number;
  clearDisabled: boolean;
  onClear: () => void;
  children: ReactNode;
}) {
  const close = () => dialogRef.current?.close();
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`${nativeDialogClassName} w-[min(36rem,calc(100%-2rem))] flex-col open:flex border-[var(--border-strong)]`}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-5">
        <h2 id={titleId} className="text-lg font-semibold text-[var(--text)]">Filters</h2>
        <button type="button" aria-label="Close filters" className={iconButtonClassName} onClick={close}>
          <X aria-hidden="true" size={18} strokeWidth={1.7} />
        </button>
      </div>
      <div className="flex flex-col gap-5 overflow-y-auto p-4 max-[360px]:gap-3 max-[360px]:p-3 sm:p-5">{children}</div>
      <div className="flex shrink-0 items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2 sm:px-5">
        <p role="status" aria-live="polite" aria-atomic="true" className="data text-[13px] text-[var(--text-secondary)]">
          {resultCount ? `${resultCount} of ${total} ${total === 1 ? 'workout' : 'workouts'}` : 'No workouts match'}
        </p>
        <button type="button" className={`${ghostButtonClassName('compact')} -mr-2 min-h-10 max-md:min-h-11`} disabled={clearDisabled} onClick={onClear}>Clear filters</button>
      </div>
    </dialog>
  );
}
