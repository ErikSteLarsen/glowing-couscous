export type RideShortcut = { keys: readonly string[]; action: string };

function Kbd({ children }: { children: string }) {
  return <kbd className="data inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-[var(--border-strong)] px-1.5 text-xs text-[var(--text)]">{children}</kbd>;
}

/** The ride's keyboard shortcuts, at the end of the settings. */
export function RideShortcuts({ shortcuts }: { shortcuts: readonly RideShortcut[] }) {
  return (
    <section aria-labelledby="ride-shortcuts-title" className="mt-5 border-t border-[var(--border)] pt-4">
      <h3 id="ride-shortcuts-title" className="text-base font-medium">Keyboard shortcuts</h3>
      <dl className="mt-2 grid gap-x-8 text-sm text-[var(--text-secondary)] sm:grid-cols-2">
        {shortcuts.map(({ keys, action }) => (
          <div key={keys[0]} className="flex min-h-9 items-center justify-between gap-3">
            <dt>{action}</dt>
            <dd className="flex gap-1.5">{keys.map((key) => <Kbd key={key}>{key}</Kbd>)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
