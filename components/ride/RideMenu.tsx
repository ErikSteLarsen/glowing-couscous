'use client';

import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { Check, ChevronDown, X, type LucideIcon } from 'lucide-react';
import { buttonFocusClassName } from '@/components/ui';

/** Keep these menus short enough to end above the YouTube player. */
export function RideMenu<Value extends string>({
  label, shortcut, choices, value, open, onOpenChange, onChoose, reset, align = 'start',
}: {
  label: string;
  shortcut: string;
  choices: readonly { id: Value; label: string; Icon?: LucideIcon }[];
  value: Value;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (choice: Value) => void;
  reset?: { label: string; value: Value };
  align?: 'start' | 'end';
}) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = choices.find(({ id }) => id === value);
  const split = !!reset;

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, onOpenChange]);

  function close() {
    onOpenChange(false);
    buttonRef.current?.focus();
  }

  function choose(choice: Value) {
    close();
    onChoose(choice);
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Tab') {
      onOpenChange(false);
      return;
    }
    // The ride's own shortcuts wait while the menu is open.
    event.stopPropagation();
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    const index = items.indexOf(document.activeElement as HTMLElement);
    const targets: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in targets) {
      event.preventDefault();
      items[targets[event.key]].focus();
    } else if (event.key === 'Escape' || event.key.toLowerCase() === shortcut.toLowerCase()) {
      event.preventDefault();
      close();
    }
  }

  return (
    <div
      ref={rootRef}
      className="relative flex shrink-0"
      onBlur={(event) => {
        // A click into the player moves focus to its frame without a pointer event here.
        if (open && event.relatedTarget === null && document.activeElement instanceof HTMLIFrameElement) onOpenChange(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}: ${current?.label}`}
        aria-keyshortcuts={shortcut}
        title={`${label} (${shortcut})`}
        className={`inline-flex h-10 max-md:h-11 items-center gap-2 border px-3 max-md:px-2 text-sm font-medium transition-colors ${buttonFocusClassName} ${split ? 'rounded-l-lg border-[var(--brand)] text-[var(--text)]' : 'rounded-lg border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--raised)] hover:text-[var(--text)]'}`}
        onClick={() => onOpenChange(!open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            onOpenChange(true);
          }
        }}
      >
        {current?.label}
        <ChevronDown aria-hidden="true" size={14} strokeWidth={1.8} className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {reset ? (
        <button
          type="button"
          aria-label={reset.label}
          aria-keyshortcuts={shortcut}
          title={`${reset.label} (${shortcut})`}
          className={`inline-flex size-10 max-md:size-11 items-center justify-center rounded-r-lg border border-l-0 border-[var(--brand)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--raised)] hover:text-[var(--text)] ${buttonFocusClassName}`}
          onClick={() => {
            onOpenChange(false);
            onChoose(reset.value);
          }}
        >
          <X aria-hidden="true" size={16} strokeWidth={1.8} />
        </button>
      ) : null}
      {open ? (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={label}
          className={`absolute ${align === 'end' ? 'right-0' : 'left-0'} top-full z-30 mt-1 w-48 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] p-0.5 shadow-[var(--shadow-overlay)]`}
          onKeyDown={onMenuKeyDown}
        >
          {choices.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={value === id}
              tabIndex={-1}
              className={`flex h-8 max-md:h-11 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] hover:bg-[var(--raised)] ${buttonFocusClassName} ${value === id ? 'text-[var(--text)]' : 'text-[var(--text-secondary)]'}`}
              onClick={() => choose(id)}
            >
              {Icon && <Icon aria-hidden="true" size={15} strokeWidth={1.7} />}
              <span className="flex-1">{label}</span>
              {value === id ? <Check aria-hidden="true" size={15} strokeWidth={2} className="text-[var(--brand)]" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
