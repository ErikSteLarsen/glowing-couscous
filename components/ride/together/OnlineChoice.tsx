'use client';

import { useId, useState, type ReactNode } from 'react';
import { formFieldClassName, formLabelClassName, getSegmentedChoiceClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { ALIAS_HINT, ALIAS_MAX, type TogetherSettings } from '@/lib/ride-together/settings';

/** Saves the choice to the account. Returns an error to show, or null once saved. */
export async function saveTogetherSettings(settings: TogetherSettings): Promise<string | null> {
  try {
    const response = await fetch('/api/ride-together', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
    const body = await response.json() as { settings?: TogetherSettings; error?: string };
    return response.ok && body.settings ? null : body.error ?? 'Could not save. Try again.';
  } catch {
    return 'Could not reach Tempo. Try again.';
  }
}

const options = [
  { enabled: true, label: 'Online', detail: 'See who rides your route and ride together.' },
  { enabled: false, label: 'Offline', detail: 'Nobody sees you. Rides are recorded and saved the same way.' },
] as const;

/**
 * Online or Offline, with what others see. Offline counts until the rider chooses. With `submitLabel` nothing is
 * saved before that button; without it a choice is saved as soon as it is complete.
 */
export function OnlineChoice({ settings, onSave, onSaved, chosen = true, suggestedName = '', submitLabel, secondary, compact = false }: {
  settings: TogetherSettings;
  onSave: (settings: TogetherSettings) => Promise<string | null>;
  onSaved?: (settings: TogetherSettings) => void;
  chosen?: boolean;
  suggestedName?: string;
  submitLabel?: string;
  /** Sits beside the submit button, such as Skip. */
  secondary?: ReactNode;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState({ ...settings, alias: settings.alias || suggestedName });
  const [picked, setPicked] = useState(chosen);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = useId();
  const changed = draft.alias !== settings.alias || draft.sharePower !== settings.sharePower || draft.enabled !== settings.enabled;

  async function save(next: TogetherSettings) {
    // Offline needs no name, so a half-typed one never stands in its way.
    const sent = next.enabled ? next : { ...next, alias: settings.alias };
    setSaving(true);
    const problem = await onSave(sent);
    setError(problem);
    setSaving(false);
    if (problem === null) onSaved?.(sent);
    // A rider who couldn't go offline is still online, and must see that.
    else if (!submitLabel && !sent.enabled) setDraft((current) => ({ ...current, enabled: settings.enabled }));
  }
  function choose(enabled: boolean) {
    const next = { ...draft, enabled };
    setDraft(next);
    setPicked(true);
    setError(null);
    // Going online waits until the rider has seen the name and saved it.
    if (!submitLabel && enabled !== settings.enabled && (!enabled || settings.alias)) void save(next);
  }

  const note = error ?? (draft.enabled
    ? !submitLabel && !settings.enabled && !saving ? `Save to go online. ${ALIAS_HINT}` : `Others on your route see this name, your rider, position and speed. ${ALIAS_HINT}`
    : null);

  return (
    <form className={compact ? 'text-sm' : 'space-y-3 text-sm'} onSubmit={(event) => { event.preventDefault(); void save(draft); }}>
      <div role="group" aria-label="Riding online" className={compact ? 'flex gap-2' : 'grid gap-2 sm:grid-cols-2'}>
        {options.map(({ enabled, label, detail }) => {
          const selected = picked && draft.enabled === enabled;
          return (
            <button key={label} type="button" aria-pressed={selected} disabled={saving} onClick={() => choose(enabled)}
              className={`${getSegmentedChoiceClassName(selected)} min-h-11 ${compact ? '' : '!flex-col !items-start gap-1 !py-3 text-left'}`}>
              <span>{label}</span>
              {!compact && <span className="text-xs font-normal text-[var(--text-muted)]">{detail}</span>}
            </button>
          );
        })}
      </div>
      {compact && !draft.enabled && <p className="mt-2 text-xs text-[var(--text-muted)]">Offline: your ride is recorded and saved the same way.</p>}
      {picked && draft.enabled && (
        <div className={`flex flex-wrap items-end gap-x-4 gap-y-2 ${compact ? 'mt-2' : ''}`}>
          <label className="grid min-w-0">
            <span className={formLabelClassName}>Name others see</span>
            <input value={draft.alias} maxLength={ALIAS_MAX} autoComplete="off" aria-describedby={hint} aria-invalid={error ? true : undefined}
              onChange={(event) => { setDraft({ ...draft, alias: event.target.value }); setError(null); }} className={`${formFieldClassName} !w-48 max-w-full`} />
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-4 accent-[var(--brand)]" checked={draft.sharePower} onChange={(event) => {
              const next = { ...draft, sharePower: event.target.checked };
              setDraft(next);
              if (!submitLabel && settings.enabled && next.alias === settings.alias) void save(next);
            }} />
            Show my power
          </label>
          {!submitLabel && changed && <button type="submit" disabled={saving} className={`${secondaryButtonClassName} min-h-11`}>{saving ? 'Saving…' : 'Save'}</button>}
        </div>
      )}
      {note && <p id={hint} role={error ? 'alert' : undefined} className={`text-xs ${compact ? 'mt-2' : ''} ${error ? 'text-[var(--status-danger)]' : 'text-[var(--text-muted)]'}`}>{note}</p>}
      {submitLabel && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving || !picked} className={`${primaryButtonClassName} ride-action`}>{saving ? 'Saving…' : submitLabel}</button>
          {secondary}
        </div>
      )}
    </form>
  );
}
