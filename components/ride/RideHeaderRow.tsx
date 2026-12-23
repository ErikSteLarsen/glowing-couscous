'use client';

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Menu as MenuIcon } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';

export type RideHeaderControl = 'fullscreen' | 'settings' | 'switch' | 'trainer' | 'view' | 'workout' | 'devices';

/** First to leave the row comes first; devices, the workout button and the view stay longest. */
const COLLAPSE_ORDER: readonly RideHeaderControl[] = ['fullscreen', 'settings', 'switch', 'trainer', 'view', 'workout', 'devices'];

/** Room for the menu button at its largest, in px. */
const MORE_WIDTH = 44;

export const rideMoreButtonClassName = `inline-flex size-10 max-md:size-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--text)] ${buttonFocusClassName}`;
export const RideMoreIcon = () => <MenuIcon aria-hidden="true" size={18} strokeWidth={1.7} />;

// Inline, so a control that left the row can still be measured and comes back as soon as it fits.
const shownStyle: CSSProperties = { display: 'inline-flex', flexShrink: 0 };
const collapsedStyle: CSSProperties = { ...shownStyle, position: 'absolute', top: 0, right: 0, visibility: 'hidden' };

/**
 * The ride header's single row: the title, then every control that fits. The rest are reported through
 * `onCollapse` and belong in the menu behind `more`.
 */
export function RideHeaderRow({ title, titleMinWidth, controls, collapsed, onCollapse, more, alwaysMore = false, keepTrainer = false }: {
  title: ReactNode;
  /** Room kept for the back link and the title, which truncates. */
  titleMinWidth: number;
  /** In the order shown. */
  controls: ReadonlyArray<{ id: RideHeaderControl; node: ReactNode }>;
  collapsed: readonly RideHeaderControl[];
  onCollapse: (collapsed: readonly RideHeaderControl[]) => void;
  more: ReactNode;
  /** The menu holds more than collapsed controls, so its button always shows. */
  alwaysMore?: boolean;
  /** The trainer's controls are used during the effort, so they never go into the menu. */
  keepTrainer?: boolean;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const ids = controls.map(({ id }) => id).join(' ');
  const collapsedKey = collapsed.join(' ');

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const items = [...row.querySelectorAll<HTMLElement>(':scope > [data-control]')];
    const measure = () => {
      const gap = Number.parseFloat(getComputedStyle(row).columnGap) || 0;
      const widths = new Map(items.map((item) => [item.dataset.control, item.offsetWidth + gap]));
      let needed = titleMinWidth + [...widths.values()].reduce((sum, width) => sum + width, 0) + (alwaysMore ? MORE_WIDTH + gap : 0);
      const next: RideHeaderControl[] = [];
      for (const id of COLLAPSE_ORDER) {
        if (needed <= row.clientWidth) break;
        if (keepTrainer && id === 'trainer') continue;
        const width = widths.get(id);
        if (width === undefined) continue;
        if (!next.length && !alwaysMore) needed += MORE_WIDTH + gap;
        needed -= width;
        next.push(id);
      }
      if (next.join(' ') !== collapsedKey) onCollapse(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const element of [row, ...items]) observer.observe(element);
    return () => observer.disconnect();
  }, [alwaysMore, collapsedKey, ids, keepTrainer, onCollapse, titleMinWidth]);

  return (
    <div ref={rowRef} className="relative flex w-full min-w-0 items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">{title}</div>
      {controls.map(({ id, node }) => {
        const hidden = collapsed.includes(id);
        return <div key={id} data-control={id} inert={hidden} style={hidden ? collapsedStyle : shownStyle}>{node}</div>;
      })}
      {alwaysMore || collapsed.length ? <div data-more style={shownStyle}>{more}</div> : null}
    </div>
  );
}
