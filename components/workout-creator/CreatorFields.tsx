import { CircleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { formFieldClassName, secondaryButtonClassName, primaryButtonClassName } from '@/components/ui';
import {
  buildIntervalSet, bumpField, checkField, defaultSet, fieldText, setFields, validateIntervalSet,
  type FieldKind, type IntervalErrors, type IntervalField, type IntervalSet,
} from '@/lib/workout-creator/fields';
import { intervalPresets } from '@/lib/workout-creator/presets';
import { creatorProfile, formatLength, formatWorkoutTime, type CreatorGroup } from '@/lib/workout-creator/tree';

export function Stepper({ label, kind, value, raw, error, note, onRaw, onCommit, onBump, id }: {
  label: string;
  kind: FieldKind;
  value: number;
  raw?: string;
  error?: string;
  note?: string;
  onRaw: (raw: string) => void;
  onCommit: () => void;
  onBump: (direction: number) => void;
  id?: string;
}) {
  const hint = useId();
  const control = (direction: number) => <button
    type="button"
    aria-label={`${direction < 0 ? 'Decrease' : 'Increase'} ${label}`}
    disabled={raw === undefined && bumpField(kind, value, direction) === value}
    onPointerDown={(event) => { if (event.currentTarget.parentElement?.contains(document.activeElement)) event.preventDefault(); }}
    onClick={() => onBump(direction)}
  >{direction < 0 ? '−' : '+'}</button>;
  return <div className="creator-number">
    <div className="creator-stepper" role="group" aria-label={label} data-invalid={Boolean(error)}>
      {control(-1)}
      <input
        id={id}
        data-creator-field
        aria-label={label}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || note ? hint : undefined}
        value={raw ?? fieldText(kind, value)}
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="done"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onRaw(event.currentTarget.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); onCommit(); }
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            onBump(event.key === 'ArrowUp' ? 1 : -1);
          }
        }}
      />
      {control(1)}
    </div>
    {error || note ? <p id={hint} className={error ? 'creator-error' : 'creator-note'} role={error ? 'alert' : 'status'}>
      {error ? <CircleAlert aria-hidden="true" size={14} /> : null}<span>{error ?? note}</span></p> : null}
  </div>;
}

export function NumberEditor({ label, kind, value, ftp, onChange, children }: {
  label: string; kind: FieldKind; value: number; ftp: number; onChange: (value: number) => void; children?: ReactNode;
}) {
  const id = useId();
  const [raw, setRaw] = useState<string>();
  const [message, setMessage] = useState<{ error?: string; note?: string }>({});
  return <div className="creator-field">
    <label htmlFor={id}>{label}</label>
    <Stepper
      id={id} label={label} kind={kind} value={value} raw={raw} error={message.error} note={message.note}
      onRaw={setRaw}
      onCommit={() => {
        if (raw === undefined) return;
        const result = checkField(kind, raw, ftp);
        if ('error' in result) setMessage({ error: `${result.error}. Kept ${fieldText(kind, value)}.` });
        else {
          setMessage({ note: result.note });
          if (result.value !== value) onChange(result.value);
        }
        setRaw(undefined);
      }}
      onBump={(direction) => {
        const next = bumpField(kind, value, direction);
        setMessage({});
        setRaw(undefined);
        if (next !== value) onChange(next);
      }}
    />
    {children}
  </div>;
}

export function TextEditor({ value, onCommit, label, id, className, maxLength, placeholder }: {
  value: string; onCommit: (value: string) => void; label: string; id?: string; className?: string; maxLength: number; placeholder?: string;
}) {
  const [raw, setRaw] = useState<string>();
  return <input id={id} aria-label={label} className={className ?? formFieldClassName} value={raw ?? value}
    maxLength={maxLength} placeholder={placeholder} onChange={(event) => setRaw(event.currentTarget.value)}
    onBlur={() => { if (raw !== undefined) onCommit(raw.trim()); setRaw(undefined); }}
    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }}
  />;
}

export function IntervalForm({ ftp, initialPreset, destination, onAdd, onClose }: {
  ftp: number; initialPreset?: number; destination: string; onAdd: (group: CreatorGroup) => string | void; onClose: () => void;
}) {
  const id = useId();
  const [preset, setPreset] = useState(initialPreset);
  const [values, setValues] = useState<IntervalSet>(() => ({
    ...defaultSet, ...(initialPreset === undefined ? {} : intervalPresets[initialPreset].values),
  }));
  const [drafts, setDrafts] = useState<Partial<Record<IntervalField, string>>>({});
  const [errors, setErrors] = useState<IntervalErrors>({});
  const [notes, setNotes] = useState<IntervalErrors>({});
  const [structureError, setStructureError] = useState('');
  const visibleValues = validateIntervalSet(values, drafts, errors, ftp).values;
  const preview = buildIntervalSet(visibleValues);
  const field = (name: IntervalField, label: string) => {
    const kind = setFields[name];
    const error = errors[name] ? `${errors[name]}. Kept ${fieldText(kind, values[name])}.` : undefined;
    return <Stepper
      id={`${id}-${name}`} label={label} kind={kind} value={values[name]} raw={drafts[name]} error={error} note={notes[name]}
      onRaw={(raw) => setDrafts((current) => ({ ...current, [name]: raw }))}
      onCommit={() => {
        const raw = drafts[name];
        if (raw === undefined) return;
        const result = checkField(kind, raw, ftp);
        setDrafts((current) => ({ ...current, [name]: undefined }));
        if ('error' in result) {
          setErrors((current) => ({ ...current, [name]: result.error }));
          return;
        }
        if (values[name] !== result.value) setPreset(undefined);
        setValues((current) => ({ ...current, [name]: result.value }));
        setErrors((current) => ({ ...current, [name]: undefined }));
        setNotes((current) => ({ ...current, [name]: result.note }));
      }}
      onBump={(direction) => {
        setPreset(undefined);
        setValues((current) => ({ ...current, [name]: bumpField(kind, current[name], direction) }));
        setDrafts((current) => ({ ...current, [name]: undefined }));
        setErrors((current) => ({ ...current, [name]: undefined }));
        setNotes((current) => ({ ...current, [name]: undefined }));
      }}
    />;
  };
  return <form
    className="creator-set-form"
    onSubmit={(event) => {
      event.preventDefault();
      const checked = validateIntervalSet(values, drafts, errors, ftp);
      setValues(checked.values);
      setErrors(checked.issues);
      setDrafts({});
      setNotes((current) => ({ ...current, ...checked.notes }));
      const needsAttention = checked.first ?? checked.clamped;
      if (needsAttention) {
        document.getElementById(`${id}-${needsAttention}`)?.focus();
        return;
      }
      setStructureError(onAdd(buildIntervalSet(checked.values)) ?? '');
    }}
  >
    <p className="creator-destination">{destination}</p>
    <p className="creator-muted">Pick a shape and adjust with − and +. You can enter 45s, 8 (min), 1:30, 120% or 300 W.</p>
    <div className="creator-presets" role="group" aria-label="Start from a shape">
      {intervalPresets.map((item, index) => <button
        type="button" key={item.name} aria-pressed={preset === index}
        onClick={() => {
          setPreset(index);
          setValues((current) => ({ ...current, ...item.values }));
          const resetFields = Object.keys(item.values) as IntervalField[];
          const clear = (state: IntervalErrors) => Object.fromEntries(Object.entries(state).filter(([key]) => !resetFields.includes(key as IntervalField)));
          setDrafts(clear);
          setErrors(clear);
          setNotes(clear);
        }}
      ><b>{item.name}</b><small>{item.description}</small></button>)}
    </div>
    <div className="creator-set-grid">
      <span /><small>Length</small><small>Power</small>
      <label htmlFor={`${id}-reps`}>Reps</label>{field('reps', 'Reps')}<span />
      <label htmlFor={`${id}-workLength`}>Work</label>{field('workLength', 'Work length')}{field('workPower', 'Work power')}
      <label htmlFor={`${id}-restLength`}>Rest</label>{field('restLength', 'Rest length')}{field('restPower', 'Rest power')}
    </div>
    <label className="creator-check"><input type="checkbox" checked={values.last} onChange={(event) => setValues({ ...values, last: event.target.checked })} />Rest after the last rep too</label>
    <div className="creator-sets" data-active={values.nested}>
      <label className="creator-check"><input type="checkbox" checked={values.nested} onChange={(event) => {
        const nested = event.target.checked;
        setValues({ ...values, nested });
        if (!nested) {
          setDrafts((current) => ({ ...current, sets: undefined, betweenLength: undefined, betweenPower: undefined }));
          setErrors((current) => ({ ...current, sets: undefined, betweenLength: undefined, betweenPower: undefined }));
        }
      }} /><span><b>Repeat this set</b><small>{values.nested ? 'Ride the block above as sets' : 'Add recovery between sets'}</small></span></label>
      {values.nested ? <div className="creator-set-grid">
        <span /><small>Length</small><small>Power</small>
        <label htmlFor={`${id}-sets`}>Sets</label>{field('sets', 'Sets')}<span />
        <label htmlFor={`${id}-betweenLength`}>Between</label>{field('betweenLength', 'Recovery between sets')}{field('betweenPower', 'Recovery power')}
      </div> : null}
    </div>
    <div className="creator-explain" aria-live="polite">
      {visibleValues.nested ? `${visibleValues.sets} sets of ` : ''}
      {visibleValues.reps} × {formatLength(visibleValues.workLength)} @ {visibleValues.workPower}%
      {visibleValues.restLength ? ` / ${formatLength(visibleValues.restLength)} @ ${visibleValues.restPower}%` : ''}
      {visibleValues.nested && visibleValues.betweenLength ? `, ${formatLength(visibleValues.betweenLength)} @ ${visibleValues.betweenPower}% between sets` : ''}
      {' · '}{formatWorkoutTime(creatorProfile([preview]).duration)}
    </div>
    {structureError ? <p className="creator-error" role="alert">{structureError}</p> : null}
    <div className="creator-dialog-actions">
      <button className={secondaryButtonClassName} type="button" onClick={onClose}>Cancel</button>
      <button
        className={primaryButtonClassName} type="submit"
        onPointerDown={(event) => { if (document.activeElement instanceof HTMLInputElement && document.activeElement.hasAttribute('data-creator-field')) event.preventDefault(); }}
      >{values.nested ? `Add ${values.sets} sets` : 'Add set'}</button>
    </div>
  </form>;
}
