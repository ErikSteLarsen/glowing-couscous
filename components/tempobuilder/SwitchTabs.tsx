'use client';

import type { KeyboardEvent, ReactNode } from 'react';
import { getSwitchOptionClassName, switchTrackClassName } from '@/components/ui';

/**
 * A segmented tablist with roving focus (arrows, Home, End). Panels use
 * `id="<idPrefix>-panel-<tab>"` and `aria-labelledby="<idPrefix>-tab-<tab>"`.
 */
export function SwitchTabs<T extends string>({ idPrefix, label, tabs, selected, onSelect, describedBy }: {
  idPrefix: string;
  label: string;
  tabs: readonly { id: T; title: ReactNode; count?: number }[];
  selected: T;
  onSelect: (tab: T) => void;
  describedBy?: string;
}) {
  function select(next: T, focus: boolean) {
    onSelect(next);
    if (focus) requestAnimationFrame(() => document.getElementById(`${idPrefix}-tab-${next}`)?.focus());
  }
  function handleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const next = { ArrowLeft: (index + last) % tabs.length, ArrowRight: (index + 1) % tabs.length, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(tabs[next].id, true);
  }
  return (
    <div role="tablist" aria-label={label} className={`${switchTrackClassName} w-full sm:w-fit`}>
      {tabs.map(({ id, title, count }, index) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${id}`}
          aria-selected={selected === id}
          aria-controls={`${idPrefix}-panel-${id}`}
          aria-describedby={selected === id ? describedBy : undefined}
          tabIndex={selected === id ? 0 : -1}
          onClick={() => select(id, false)}
          onKeyDown={(event) => handleKey(event, index)}
          className={`${getSwitchOptionClassName(selected === id)} flex-1 gap-2 whitespace-nowrap min-h-11`}
        >
          {title}
          {count === undefined ? null : <span className="data text-xs font-medium text-[var(--text-secondary)]">{count}</span>}
        </button>
      ))}
    </div>
  );
}
