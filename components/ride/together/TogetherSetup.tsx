'use client';

import { useId, useState } from 'react';
import { formFieldClassName, formLabelClassName, secondaryButtonClassName } from '@/components/ui';
import { Toggle } from '@/components/tempobuilder/Toggle';
import { ALIAS_HINT, ALIAS_MAX, type TogetherSettings } from '@/lib/ride-together/settings';

/** Turns riding with others on or off, and what they see. */
export function TogetherSetup({ settings, onSave }: { settings: TogetherSettings; onSave: (settings: TogetherSettings) => Promise<string | null> }) {
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = useId();
  const changed = draft.alias !== settings.alias || draft.sharePower !== settings.sharePower || draft.enabled !== settings.enabled;

  async function save(next: TogetherSettings) {
    setSaving(true);
    setError(await onSave(next));
    setSaving(false);
  }
  function toggle(enabled: boolean) {
    const next = { ...draft, enabled };
    setDraft(next);
    setError(null);
    // Turning on without a name waits for the name.
    if (!enabled || next.alias.trim()) void save(next);
  }

  return (
    <section aria-label="Ride with others" className="mt-3 border-t border-[var(--border)] pt-2 text-sm">
      <div className="flex min-h-11 items-center gap-3">
        <Toggle label="Ride with others" checked={draft.enabled} disabled={saving} onChange={toggle} />
        <span aria-hidden="true" className="font-medium">Ride with others</span>
        {!draft.enabled && <span className="text-[var(--text-muted)] max-sm:hidden">See who else is on the route</span>}
      </div>
      {draft.enabled && (
        <form className="flex flex-wrap items-end gap-x-4 gap-y-2" onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
          <label className="grid gap-1">
            <span className={formLabelClassName}>Name others see</span>
            <input value={draft.alias} maxLength={ALIAS_MAX} autoComplete="off" aria-describedby={hint} aria-invalid={error ? true : undefined}
              onChange={(event) => { setDraft({ ...draft, alias: event.target.value }); setError(null); }} className={`${formFieldClassName} w-48`} />
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={draft.sharePower} onChange={(event) => setDraft({ ...draft, sharePower: event.target.checked })} />
            Show my power
          </label>
          {changed && <button type="submit" disabled={saving} className={`${secondaryButtonClassName} min-h-11`}>{saving ? 'Saving…' : 'Save'}</button>}
          <p id={hint} role={error ? 'alert' : undefined} className={`basis-full text-xs ${error ? 'text-[var(--status-danger)]' : 'text-[var(--text-muted)]'}`}>
            {error ?? (settings.enabled ? 'Others on the route see this name, your position and your speed while you ride.' : ALIAS_HINT)}
          </p>
        </form>
      )}
    </section>
  );
}
