'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronRight, GripVertical, Play, Redo2, Undo2, X } from 'lucide-react';
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import { BackButton, ghostButtonClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import { Menu, MenuContent, MenuItem, OverflowMenuTrigger } from '@/components/tempobuilder/Menu';
import {
  creatorMetrics, creatorName, creatorProfile, formatLength, formatWorkoutTime, rankedGroups, repeat,
  repeatSummary, workSteps, type CreatorDraft, type CreatorNode, type CreatorGroup, type CreatorStep,
} from '@/lib/workout-creator/tree';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import { zoneForPct } from '@/lib/workout-catalog/metrics';
import { bumpField } from '@/lib/workout-creator/fields';
import { intervalPresets, pieces, templates, type Piece } from '@/lib/workout-creator/presets';
import { CreatorChart, powerText, selectionId, type Selection } from './CreatorChart';
import { CreatorInspector, kinds, pieceName, type RowAction } from './CreatorInspector';
import { IntervalForm, TextEditor } from './CreatorFields';
import { canPlace, listAt, moveNode, nodeAt, type Destination } from './creator-editing';
import { useCreatorDrag } from './useCreatorDrag';
import './creator.css';

function stepZone(step: CreatorStep) {
  if (step.type === 'free' || step.legacy?.kind === 'pause') return null;
  if (step.legacy && step.legacy.target?.metric !== 'power') return getTempoZoneMeta(step.legacy.zone);
  return getTempoZoneMeta(zoneForPct(step.type === 'ramp' ? (step.start + step.end) / 2 : step.start));
}

function StepSwatch({ step }: { step: CreatorStep }) {
  const zone = stepZone(step);
  return <span aria-hidden="true" className="creator-swatch" data-free={step.type === 'free'}
    style={{ backgroundColor: step.type === 'free' ? undefined : zone?.solid ?? 'var(--border-strong)' }} />;
}

type Overlay =
  | { type: 'interval'; at: Destination; preset?: number }
  | { type: 'add'; parent?: number[] }
  | { type: 'edit' };
type Snapshot = { draft: CreatorDraft; selection: Selection | null; expanded: boolean; template: number | null };
type Edit = { before: Snapshot; after: Snapshot; label: string; key?: string; time: number };
type Recent = { id: number; title: string };

const subscribePhone = (listener: () => void) => {
  const query = window.matchMedia('(width < 768px)');
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};
const isPhone = () => window.matchMedia('(width < 768px)').matches;
const desktop = () => false;
const zoneLabels = ['Easy', 'Endurance', 'Tempo', 'Threshold', 'VO2+'];
const undoVerbs: Record<string, string> = {
  Added: 'add', Changed: 'change', Deleted: 'delete', Duplicated: 'duplicate',
  Moved: 'move', Renamed: 'rename', Started: 'start', Removed: 'remove', Wrapped: 'wrap', Ungrouped: 'ungroup',
};

export function WorkoutCreator({ draft, onChange, onSave, onBack, pending, ftp, newWorkout, startExpanded, recent, loadRecent, notices }: {
  draft: CreatorDraft;
  onChange: (draft: CreatorDraft) => void;
  onSave: (draft: CreatorDraft, ride: boolean) => void;
  onBack: () => void;
  pending: boolean;
  ftp: number | null;
  newWorkout: boolean;
  startExpanded: boolean;
  recent: Recent[];
  loadRecent: (id: number) => Promise<CreatorDraft | null>;
  notices?: ReactNode;
}) {
  const phone = useSyncExternalStore(subscribePhone, isPhone, desktop);
  const [expanded, setExpanded] = useState(!newWorkout || startExpanded);
  const [template, setTemplate] = useState<number | null>(newWorkout && !startExpanded && draft.items.length ? 0 : null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [status, setStatus] = useState<{ label: string; edit?: Edit } | null>(null);
  const [zones, setZones] = useState(false);
  const [keyboardInset, setKeyboardInset] = useState(0);
  const current = useRef(draft);
  const history = useRef<Edit[]>([]);
  const future = useRef<Edit[]>([]);
  const launcher = useRef<HTMLElement | null>(null);
  const inspector = useRef<HTMLDivElement>(null);
  const chartOrigin = useRef(false);
  const recentRequest = useRef(0);
  const statusTimer = useRef<number>(0);
  const profile = useMemo(() => creatorProfile(draft.items), [draft.items]);
  const metrics = useMemo(() => creatorMetrics(profile), [profile]);
  const selected = selection ? nodeAt(draft.items, selection.path) : null;
  const templateProfiles = useMemo(() => templates.map((item) => creatorProfile(item.items())), []);

  useEffect(() => { current.current = draft; }, [draft]);
  useEffect(() => () => window.clearTimeout(statusTimer.current), []);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!phone || !viewport) return;
    const update = () => setKeyboardInset(Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop));
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, [phone]);

  function announce(label: string, edit?: Edit) {
    setStatus({ label, edit });
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(null), 5000);
  }

  function apply(state: Snapshot) {
    current.current = state.draft;
    onChange(state.draft);
    setSelection(state.selection);
    setExpanded(state.expanded);
    setTemplate(state.template);
  }

  function commit(label: string, mutate: (next: CreatorDraft) => void, options: Partial<Omit<Snapshot, 'draft'>> & { key?: string } = {}) {
    recentRequest.current += 1;
    const before = { draft: current.current, selection, expanded, template };
    const next = structuredClone(before.draft);
    mutate(next);
    const after = { draft: next, selection: options.selection === undefined ? selection : options.selection,
      expanded: options.expanded ?? expanded, template: options.template === undefined ? template : options.template };
    const last = history.current.at(-1);
    const time = Date.now();
    const edit = { before: options.key && last?.key === options.key && time - last.time < 1200 ? last.before : before,
      after, label, key: options.key, time };
    if (edit.before !== before) history.current.pop();
    history.current.push(edit);
    if (history.current.length > 200) history.current.shift();
    future.current = [];
    apply(after);
    announce(label, edit);
  }

  function undo(edit?: Edit) {
    if (edit && history.current.at(-1) !== edit) return;
    const previous = history.current.pop();
    if (!previous) return;
    recentRequest.current += 1;
    future.current.push(previous);
    apply(previous.before);
    announce(`Undid: ${previous.label.toLowerCase()}`);
  }
  function redo() {
    const next = future.current.pop();
    if (!next) return;
    recentRequest.current += 1;
    history.current.push(next);
    apply(next.after);
    announce(`Redid: ${next.label.toLowerCase()}`);
  }

  function editNode(path: number[], label: string, action: (node: CreatorNode) => void, key?: string) {
    if (!nodeAt(current.current.items, path)) return;
    commit(label, (next) => action(nodeAt(next.items, path)!), { key: key ? `${path.join('.')}-${key}` : undefined });
  }

  function open(next: Overlay) {
    if (!overlay) {
      launcher.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      // A toast from before the dialog opened is stale inside it.
      window.clearTimeout(statusTimer.current);
      setStatus(null);
    }
    setOverlay(next);
  }

  function select(next: Selection | null, edit = false) {
    if (drag.suppressClick()) return;
    setSelection(next);
    if (next && edit && phone) open({ type: 'edit' });
  }

  function insertion(piece: Piece, parent?: number[]): Destination {
    const items = current.current.items;
    if (parent) return { parent, index: listAt(items, parent)?.length ?? 0 };
    if (piece === 'warmup') return { parent: [], index: 0 };
    if (piece === 'cooldown' || !selection) return { parent: [], index: items.length };
    if (piece === 'set') return { parent: [], index: selection.path[0] + 1 };
    if (selection.recovery) return { parent: selection.path, index: listAt(items, selection.path)?.length ?? 0 };
    return { parent: selection.path.slice(0, -1), index: selection.path.at(-1)! + 1 };
  }

  function addNode(node: CreatorNode, at: Destination, label: string) {
    if (!canPlace(node, at.parent)) return 'Repeats can nest at most 3 levels deep.';
    const path = [...at.parent, at.index];
    commit(label, (next) => listAt(next.items, at.parent)?.splice(at.index, 0, node), { selection: { path }, expanded: true, template: null });
    return undefined;
  }

  function addPiece(piece: Piece, parent?: number[], preset?: number) {
    const at = insertion(piece, parent);
    if (piece === 'set') return open({ type: 'interval', at, preset });
    const error = addNode(pieces[piece].make(), at, `Added ${pieces[piece].label.toLowerCase()}`);
    if (error) return announce(error);
    const shouldEdit = phone && overlay?.type === 'add' && ['steady', 'rest', 'ramp', 'free'].includes(piece);
    setOverlay(shouldEdit ? { type: 'edit' } : null);
  }

  function move(from: number[], to: Destination, label = 'Moved piece') {
    const nextItems = structuredClone(current.current.items);
    const path = moveNode(nextItems, from, to);
    if (!path) return;
    const hadRowFocus = document.activeElement?.getAttribute('data-creator-row') === from.join('.');
    commit(label, (next) => { next.items = nextItems; }, { selection: { path }, template: null });
    if (hadRowFocus) requestAnimationFrame(() => {
      drag.root.current?.querySelector<HTMLElement>(`[data-creator-row="${path.join('.')}"]`)?.focus();
    });
  }
  const drag = useCreatorDrag(draft.items, move, () => announce('Not moved. Hold over the new spot, then lift your finger.'));

  function actions(path: number[]): RowAction[] {
    const parent = path.slice(0, -1);
    const index = path.at(-1)!;
    const list = listAt(draft.items, parent)!;
    const node = list[index];
    const above = list[index - 1];
    const below = list[index + 1];
    const actions: RowAction[] = [
      { label: 'Move up', slot: 'nudge', disabled: !above, run: () => move(path, { parent, index: index - 1 }, 'Moved up') },
      { label: 'Move down', slot: 'nudge', disabled: !below, run: () => move(path, { parent, index: index + 2 }, 'Moved down') },
    ];
    if (above?.kind === 'repeat' && canPlace(node, [...parent, index - 1])) actions.push({
      label: `Move into ${pieceName(above)} above`, short: `Move into ${pieceName(above)}`,
      run: () => move(path, { parent: [...parent, index - 1], index: above.items.length }, `Moved into ${pieceName(above)} above`),
    });
    if (below?.kind === 'repeat' && canPlace(node, [...parent, index + 1])) actions.push({
      label: `Move into ${pieceName(below)} below`, short: `Move into ${pieceName(below)}`,
      run: () => move(path, { parent: [...parent, index + 1], index: 0 }, `Moved into ${pieceName(below)} below`),
    });
    const owner = parent.length ? nodeAt(draft.items, parent) : null;
    if (owner?.kind === 'repeat') actions.push({
      label: `Move out of ${pieceName(owner)}`,
      run: () => move(path, { parent: parent.slice(0, -1), index: parent.at(-1)! + (index === 0 && list.length > 1 ? 0 : 1) }, `Moved out of ${pieceName(owner)}`),
    });
    actions.push({
      label: 'Wrap in repeat',
      disabled: !canPlace(repeat(2, [node]), parent),
      run: () => commit('Wrapped in repeat', (next) => {
        const siblings = listAt(next.items, parent)!;
        siblings[index] = repeat(2, [siblings[index]], node.kind === 'repeat' ? { duration: 300, power: 55, afterLast: false } : undefined);
      }, { selection: { path } }),
    });
    if (node.kind === 'repeat') actions.push({
      label: 'Ungroup', run: () => commit('Ungrouped', (next) => {
        listAt(next.items, parent)!.splice(index, 1, ...node.items);
      }, { selection: node.items.length ? { path } : null }),
    });
    actions.push({
      label: 'Duplicate', slot: 'duplicate', run: () => commit('Duplicated', (next) => {
        const siblings = listAt(next.items, parent)!;
        siblings.splice(index + 1, 0, structuredClone(siblings[index]));
      }, { selection: { path: [...parent, index + 1] } }),
    }, {
      label: 'Delete', danger: true, run: () => {
        commit(`Deleted ${node.kind === 'repeat' ? 'repeat' : pieceName(node).toLowerCase()}`, (next) => listAt(next.items, parent)!.splice(index, 1), {
          selection: list.length > 1 ? { path: [...parent, Math.min(index, list.length - 2)] } : parent.length ? { path: parent } : null,
        });
        setOverlay(null);
      },
    });
    return actions;
  }

  function rowKeys(event: KeyboardEvent<HTMLDivElement>, path: number[]) {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select({ path }, true);
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (event.altKey) actions(path)[event.key === 'ArrowUp' ? 0 : 1].run();
      else {
        const rows = Array.from(drag.root.current?.querySelectorAll<HTMLElement>('[data-creator-row]') ?? []);
        rows[rows.indexOf(event.currentTarget) + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
      }
    } else if (event.altKey && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
      event.preventDefault();
      actions(path).find(({ label }) => label.startsWith(event.key === 'ArrowRight' ? 'Move into' : 'Move out'))?.run();
    } else if (event.key === 'Delete' || event.key === 'Backspace' || (!event.metaKey && !event.ctrlKey && ['g', 'd'].includes(event.key.toLowerCase()))) {
      event.preventDefault();
      const label = event.key.toLowerCase() === 'd' ? 'Duplicate' : event.key.toLowerCase() === 'g' ? event.shiftKey ? 'Ungroup' : 'Wrap in repeat' : 'Delete';
      const action = actions(path).find((item) => item.label === label);
      if (action && !action.disabled) action.run();
    } else if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      event.preventDefault();
      event.currentTarget.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.click();
    }
  }

  function save(ride: boolean) {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    if (pending || !creatorProfile(current.current.items).segments.some(({ step }) => step.legacy?.kind !== 'pause')) return;
    onSave(current.current, ride);
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented) return;
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      if (modifier && (key === 'z' || key === 's')) {
        event.preventDefault();
        if (key === 'z') {
          if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
          if (event.shiftKey) redo();
          else undo();
        } else if (!overlay) {
          if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
          save(false);
        }
      }
      if (key === 'escape' && chartOrigin.current && inspector.current?.contains(document.activeElement)) {
        chartOrigin.current = false;
        drag.root.current?.querySelector<SVGSVGElement>('[data-creator-chart]')?.focus();
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });

  function chartEdit(next: Selection) {
    select(next, true);
    setExpanded(true);
    if (!phone) {
      chartOrigin.current = true;
      requestAnimationFrame(() => {
        const field = next.recovery ? 'Rest length' : nodeAt(current.current.items, next.path)?.kind === 'repeat' ? 'Repeat count' : 'Length';
        inspector.current?.querySelector<HTMLInputElement>(`input[aria-label="${field}"]`)?.focus();
      });
    }
  }

  function loadTemplate(index: number) {
    commit(`Started from ${templates[index].name}`, (next) => {
      next.items = templates[index].items();
      next.auto = true;
    }, { template: index, selection: null, expanded: false });
  }

  async function selectRecent(workout: Recent) {
    const request = ++recentRequest.current;
    const recent = await loadRecent(workout.id);
    if (request !== recentRequest.current) return;
    if (!recent) return announce('Could not open this workout. Try again.');
    commit(`Started from ${workout.title}`, (next) => Object.assign(next, recent), { template: null, selection: null, expanded: true });
  }

  function presets() {
    return <div className="creator-shapes"><h3>Interval set from a shape</h3><div className="creator-presets">
      {intervalPresets.map((item, index) => <button key={item.name} type="button"
        aria-label={`Interval set: ${item.name}, ${item.description}`}
        onClick={() => addPiece('set', undefined, index)}><b>{item.name}</b><small>{item.description}</small></button>)}
    </div></div>;
  }

  function palette(parent?: number[]) {
    return <div className="creator-palette">{(Object.keys(pieces) as Piece[]).map((kind) => {
      const item = pieces[kind];
      return <button key={kind} type="button" onClick={() => addPiece(kind, parent)} data-featured={kind === 'set'}>
        <PieceGlyph kind={kind} /><span><b>{item.label}</b><small>{item.description}</small></span>
      </button>;
    })}</div>;
  }

  function rows(items: CreatorNode[], parent: number[] = []) {
    return <div className="creator-list" data-creator-list={parent.join('.')} role={parent.length ? 'group' : 'tree'}
      aria-label={parent.length ? undefined : 'Workout steps'}>
      {!items.length ? <p className="creator-empty">{parent.length ? 'Add or drag a piece here.' : 'Add a warm-up, then an interval set.'}</p> : null}
      {items.map((node, index) => {
        const path = [...parent, index];
        const id = path.join('.');
        const label = pieceName(node);
        const group = node.kind === 'repeat';
        const zone = group ? null : stepZone(node);
        const isSelected = selectionId(selection) === id;
        const isLifted = drag.view?.source.join('.') === id;
        const grip = <button type="button" className="creator-grip" aria-label={`Drag ${label}${phone ? ' (press and hold)' : ''}`}
          tabIndex={-1} onPointerDown={(event) => drag.start(event, path)} onContextMenu={(event) => event.preventDefault()}
          onClick={(event) => event.stopPropagation()}><GripVertical aria-hidden="true" size={16} /></button>;
        const menu = phone ? <ChevronRight className="creator-row-chevron" aria-hidden="true" size={14} /> : <Menu>
          <OverflowMenuTrigger aria-label={`Actions for ${label}`} tabIndex={-1} onClick={(event) => event.stopPropagation()} />
          <MenuContent align="end">{actions(path).map((action) => <MenuItem key={action.label} disabled={action.disabled}
            destructive={action.danger} onSelect={action.run}>{action.label}</MenuItem>)}</MenuContent>
        </Menu>;
        const row = <div className={group ? 'creator-group-head' : 'creator-step'} data-creator-row={id} data-selected={isSelected}
          tabIndex={0} role="treeitem" aria-expanded={group ? true : undefined} aria-selected={isSelected} aria-level={path.length}
          aria-label={group ? label : `${label}, ${formatLength(node.duration)}, ${powerText(node, ftp)}${zone ? `, ${zone.label}` : ''}`}
          onClick={() => select({ path }, true)} onKeyDown={(event) => rowKeys(event, path)}>
          {grip}
          {group ? <>
            <b className="creator-repeat-title">Repeat</b>
            <div className="creator-count">
              {[-1, 1].map((dir) => <button key={dir} type="button" tabIndex={-1} disabled={dir < 0 ? node.reps <= 1 : node.reps >= 30}
                aria-label={dir < 0 ? 'Fewer repeats' : 'More repeats'} onClick={(event) => {
                  event.stopPropagation();
                  editNode(path, 'Changed reps', (group) => { if (group.kind === 'repeat') group.reps += dir; }, 'reps');
                }}>{dir < 0 ? '−' : '+'}</button>)}
              <b>{node.reps}×</b>
            </div>
            <small className="creator-group-summary">{node.items.length === 1 ? (node.items[0].kind === 'step'
              ? `${formatLength(node.items[0].duration)} ${powerText(node.items[0], null)}` : `sets of ${repeatSummary(node.items[0])}`)
              : `${node.items.length} pieces`} · {formatWorkoutTime(creatorProfile([node]).duration)} total</small>
          </> : <>
            <StepSwatch step={node} />
            <span className="creator-step-name"><b>{node.legacy?.reps && node.legacy.reps > 1 ? `${node.legacy.reps}× ` : ''}{label}</b>
              <small>{zone ? <span>{zone.label} · </span> : null}<span className="creator-only-desktop">{kinds[node.type]}</span><span className="creator-only-phone">{powerText(node, null)}</span>
                {node.cadence ? <span className="creator-tag">{node.cadence} rpm</span> : null}
                {node.mode === 'resistance' ? <span className="creator-tag">Resistance</span> : null}
                {node.cue ? <span className="creator-tag" title={node.cue}>{node.cue}</span> : null}
              </small>
            </span>
            <span className="creator-step-duration">{formatLength(node.duration)}</span>
            <span className="creator-step-power">{powerText(node, ftp)}</span>
          </>}
          {menu}
        </div>;
        const noun = group && node.items.some((child) => child.kind === 'repeat') ? 'set' : 'rep';
        return <div key={id} data-creator-node="" data-lifted={isLifted || undefined} data-drop={drag.view?.gap?.parent.join('.') === id || undefined}
          className={group ? 'creator-group' : undefined}>
          {row}
          {group ? <>
            {rows(node.items, path)}
            {node.recovery ? <button type="button" className="creator-recovery" data-selected={selectionId(selection) === `${id}:rest`}
              onClick={() => select({ path, recovery: true }, true)}>
              <b>Rest between {noun}s</b> · {formatLength(node.recovery.duration)} @ {node.recovery.power}%
              <small>{node.recovery.afterLast ? 'also after' : 'not after'} the last {noun}</small>
            </button> : <button type="button" className="creator-recovery" onClick={() => {
              editNode(path, `Added rest between ${noun}s`, (group) => {
                if (group.kind === 'repeat') group.recovery = { duration: noun === 'set' ? 300 : 120, power: noun === 'set' ? 55 : 50, afterLast: false };
              });
            }}>+ Rest between {noun}s</button>}
            {!phone ? <button type="button" className={ghostButtonClassName('compact')} onClick={() => open({ type: 'add', parent: path })}>+ Add inside</button> : null}
          </> : null}
        </div>;
      })}
    </div>;
  }

  /** The toast and its Undo, only while one is live. Dialogs keep the row's space free so nothing shifts or is covered. */
  function statusStrip(inDialog = false) {
    const toast = status ? <div className="creator-toast"><span>{status.label}</span>
      {status.edit ? <button type="button" className={ghostButtonClassName('compact')} onClick={() => undo(status.edit)}>
        Undo: {status.label.replace(/^\w+/, (first) => undoVerbs[first] ?? first.toLowerCase())}
      </button> : null}</div> : null;
    return inDialog || status ? <div className="creator-status" data-live={status ? true : undefined} aria-live={inDialog ? 'polite' : undefined}>{toast}</div> : null;
  }

  const dragNode = drag.view ? nodeAt(draft.items, drag.view.source) : null;

  const inspectorContent = selection && selected ? <CreatorInspector key={selection.path.join('.')} node={selected}
    selection={selection} items={draft.items} ftp={ftp} onSelect={(next) => select(next)}
    onEdit={(label, action, key) => editNode(selection.path, label, action, key)}
    actions={actions(selection.path)} onAddInside={() => open({ type: 'add', parent: selection.path })} /> : null;

  const saveActions = <div className="creator-save">
    <button type="button" className={secondaryButtonClassName} disabled={pending || !profile.segments.some(({ step }) => step.legacy?.kind !== 'pause')}
      onClick={() => save(false)}>{pending ? 'Saving…' : 'Save'}</button>
    <button type="button" className={primaryButtonClassName} disabled={pending || !profile.segments.some(({ step }) => step.legacy?.kind !== 'pause')}
      onClick={() => save(true)}><Play aria-hidden="true" size={15} />Save and ride</button>
  </div>;

  return <div className="workout-creator" ref={drag.root}>
    <div className="creator-scroll">
      <header className="creator-header">
        <BackButton destination="Workouts" onClick={onBack} disabled={pending} />
        <h1 className="creator-heading">{newWorkout ? 'Build workout' : 'Edit workout'}</h1>
        <div className="creator-name">
          <TextEditor label="Workout name" value={creatorName(draft)} maxLength={120} className="creator-name-input"
            onCommit={(title) => commit('Renamed workout', (next) => { next.title = title; next.auto = !title; })} />
          <button type="button" className="creator-auto" aria-pressed={Boolean(draft.auto)} aria-label="Automatic name"
            onClick={() => commit(draft.auto ? 'Turned off automatic name' : 'Turned on automatic name', (next) => {
              if (next.auto) next.title = creatorName(next);
              next.auto = !next.auto;
            })}>Auto</button>
        </div>
        <div className="creator-history">
          <button type="button" aria-label="Undo" disabled={!history.current.length} onClick={() => undo()}><Undo2 aria-hidden="true" size={18} /></button>
          <button type="button" aria-label="Redo" disabled={!future.current.length} onClick={redo}><Redo2 aria-hidden="true" size={18} /></button>
        </div>
        <dl className="creator-stats">
          <div><dt>Time</dt><dd>{formatWorkoutTime(profile.duration)}</dd></div>
          <div><dt>TSS</dt><dd>{metrics.tss}</dd></div>
          <div><dt>IF</dt><dd>{metrics.intensity.toFixed(2)}</dd></div>
          {metrics.free ? <div><dt>Free</dt><dd>{formatWorkoutTime(metrics.free)}</dd></div> : null}
        </dl>
        {!phone ? saveActions : null}
      </header>
      {notices ? <div className="creator-notices">{notices}</div> : null}
      <section className="creator-panel creator-profile" aria-label="Intensity profile">
        <CreatorChart profile={profile} ftp={ftp} phone={phone} selection={selection} onSelect={select} onEdit={chartEdit} />
        <div className="creator-caption">
          {selected ? <span><b>{selection?.recovery ? 'Recovery' : pieceName(selected)}</b> · {selected.kind === 'step'
            ? `${formatLength(selected.duration)} · ${powerText(selected, phone ? null : ftp)}`
            : `${repeatSummary(selected)} · ${formatWorkoutTime(creatorProfile([selected]).duration)} total`}</span>
            : <span>{phone ? 'Tap a block to select it' : 'Click a block or bracket to select it'}</span>}
          {selected && phone && selection ? <button className={ghostButtonClassName('compact')} type="button" onClick={() => chartEdit(selection)}>Edit</button> : null}
          {selected ? <button type="button" className={ghostButtonClassName('compact')} onClick={() => select(null)}>Clear</button> : null}
          <button type="button" className={ghostButtonClassName('compact')} aria-expanded={zones} onClick={() => setZones(!zones)}>Time in zone</button>
        </div>
        {zones ? <dl className="creator-zones">{metrics.zones.map((time, index) => <div key={index}>
          <dt><i style={{ background: `var(--color-zone-${index + 1})` }} />Z{index + 1} {zoneLabels[index]}</dt>
          <dd>{formatLength(Math.round(time))}</dd>
        </div>)}</dl> : null}
      </section>
      {!expanded ? <div className="creator-start">
        <section className="creator-panel creator-templates">
          <div className="creator-section-title"><h2>Start from a template</h2>
            <button type="button" className={ghostButtonClassName('compact')} onClick={() => commit('Started empty', (next) => {
              next.items = []; next.title = ''; next.summary = ''; next.auto = true;
            }, { selection: null, expanded: true, template: null })}>Start empty</button>
          </div>
          <div className="creator-template-grid">{templates.map((item, index) => <button key={item.name} type="button" aria-pressed={template === index}
            onClick={() => loadTemplate(index)}><b>{item.name}</b><small>{item.description}</small><CreatorChart profile={templateProfiles[index]} mini /></button>)}</div>
          {recent.length ? <div className="creator-recent"><h3>Recent workouts</h3>{recent.map((item) => <button
            key={item.id} type="button" className={secondaryButtonClassName} onClick={() => void selectRecent(item)}>{item.title}</button>)}</div> : null}
        </section>
        <section className="creator-panel creator-tune" aria-label="Tune">
          <Tune draft={draft} ftp={ftp} onEdit={commit} />
          <button type="button" className={secondaryButtonClassName} onClick={() => setExpanded(true)}>Edit steps</button>
        </section>
      </div> : <div className="creator-builder">
        {!phone ? <aside className="creator-panel creator-add"><h2>Add a piece</h2>{palette()}{presets()}</aside> : null}
        <section className="creator-panel creator-tree">
          <div className="creator-section-title"><h2>Steps</h2>
            <button type="button" className={ghostButtonClassName('compact')} onClick={() => setExpanded(false)}>Templates &amp; dials</button>
          </div>
          {rows(draft.items)}
          {phone ? <>
            <div className="creator-quick" role="group" aria-label="Quick add">
              {!draft.items.some((node) => node.kind === 'step' && node.phase === 'warmup') ? <button type="button" onClick={() => addPiece('warmup')}>+ Warm-up</button> : null}
              <button type="button" data-featured onClick={() => addPiece('set')}>+ Interval set…</button>
              <button type="button" onClick={() => addPiece('rest')}>+ Easy</button>
              {draft.items.length > 0 && !draft.items.some((node) => node.kind === 'step' && node.phase === 'cooldown') ? <button type="button" onClick={() => addPiece('cooldown')}>+ Cool-down</button> : null}
            </div>
            {presets()}
            <button type="button" className={secondaryButtonClassName} onClick={() => open({ type: 'add' })}>+ Add a piece</button>
          </> : null}
          {!phone ? <p className="creator-muted creator-hint">Drag the grip or use Alt + ↑ and ↓ to reorder. Alt + → moves into a repeat and Alt + ← moves out.</p> : null}
        </section>
        {!phone ? <aside className="creator-panel" ref={inspector}>{inspectorContent ?? <Tune draft={draft} ftp={ftp} onEdit={commit} />}</aside> : null}
      </div>}
      <details className="creator-workout-notes"><summary>Workout notes</summary>
        <TextEditor label="Workout notes" value={draft.summary} maxLength={10000} onCommit={(summary) => {
          if (summary !== draft.summary) commit('Changed workout notes', (next) => { next.summary = summary; });
        }} />
      </details>
    </div>
    {!overlay ? <p className="creator-live" role="status" aria-live="polite">{status?.label ?? ''}</p> : null}
    {!overlay ? statusStrip() : null}
    {phone ? saveActions : null}
    {overlay && (overlay.type !== 'edit' || selected) ? <Dialog open onOpenChange={(open) => { if (!open) setOverlay(null); }}>
      <DialogBackdrop className="creator-backdrop" />
      <DialogContent className="creator-dialog" data-kind={overlay.type}
        initialFocus={overlay.type === 'interval' && !phone ? overlay.preset === undefined ? '.creator-presets button' : 'input[aria-label="Work length"]' : 'content'}
        finalFocus={() => launcher.current}
        data-keyboard={phone && keyboardInset > 80 ? true : undefined}
        style={{ '--creator-keyboard-inset': `${keyboardInset}px` } as CSSProperties}
      >
        <header className="creator-dialog-header">
          <DialogTitle>{overlay.type === 'interval' ? 'Add interval set' : overlay.type === 'add' ? 'Add a piece' : selected ? pieceName(selected) : 'Edit piece'}</DialogTitle>
          <button type="button" aria-label="Close" onClick={() => setOverlay(null)}><X aria-hidden="true" size={18} /></button>
        </header>
        <div className="creator-dialog-scroll">
          {overlay.type === 'interval' ? <IntervalForm
            ftp={ftp ?? 250} initialPreset={overlay.preset} destination={destinationText(draft.items, overlay.at)}
            onAdd={(group: CreatorGroup) => {
              const error = addNode(group, overlay.at, group.items[0]?.kind === 'repeat'
                ? `Added ${group.reps} sets of ${group.items[0].reps} reps` : 'Added interval set');
              if (!error) setOverlay(null);
              return error;
            }} onClose={() => setOverlay(null)}
          /> : overlay.type === 'add' ? palette(overlay.parent) : inspectorContent}
        </div>
        {statusStrip(true)}
        {overlay.type === 'edit' ? <footer className="creator-dialog-footer">
          <button type="button" className={primaryButtonClassName} onClick={() => setOverlay(null)}>Done</button>
        </footer> : null}
      </DialogContent>
    </Dialog> : null}
    {drag.view ? <>
      {dragNode ? <DragClone node={dragNode} view={drag.view} ftp={ftp} /> : null}
      {drag.view.gap ? <div className="creator-drop-line" style={{ left: drag.view.gap.x, top: drag.view.gap.y, width: drag.view.gap.width }}>
        <span>{drag.view.dropLabel}</span>
      </div> : null}
    </> : null}
  </div>;
}

/** The lifted row: an elevated copy that follows the pointer, held clear of the finger on touch. */
function DragClone({ node, view, ftp }: { node: CreatorNode; view: NonNullable<ReturnType<typeof useCreatorDrag>['view']>; ftp: number | null }) {
  const { lifted } = view;
  // Touch: a compact tag held well above the finger, so the insertion line and the row under it stay in view.
  // Mouse: the full row, hung just below the pointer.
  const width = view.touch ? 168 : Math.min(lifted?.width ?? 280, 420);
  const top = view.touch ? view.y - 84 : view.y + 14;
  const left = view.touch ? Math.min(Math.max(8, view.x - 28), Math.max(8, window.innerWidth - width - 8))
    : Math.min(Math.max(8, (lifted?.left ?? view.x - 20) + 8), Math.max(8, window.innerWidth - width - 8));
  const group = node.kind === 'repeat';
  return <div className="creator-drag-clone" aria-hidden="true" data-touch={view.touch || undefined}
    style={{ left, top, width, minHeight: view.touch ? undefined : lifted?.height }}>
    <GripVertical aria-hidden="true" size={16} className="creator-drag-grip" />
    {group ? <span className="creator-swatch" data-group="true" /> : <StepSwatch step={node} />}
    <span className="creator-step-name"><b>{pieceName(node)}</b>
      <small>{group ? `${formatWorkoutTime(creatorProfile([node]).duration)} total` : powerText(node, ftp)}</small></span>
    {group ? null : <span className="creator-step-duration">{formatLength(node.duration)}</span>}
  </div>;
}

function destinationText(items: CreatorNode[], { parent, index }: Destination) {
  const owner = parent.length ? nodeAt(items, parent) : null;
  if (owner) return `Goes inside ${pieceName(owner)}, at its end`;
  return index > 0 && items[index - 1] ? `Goes at the top level, after ${pieceName(items[index - 1])}` : 'Goes at the start of the workout';
}

function PieceGlyph({ kind }: { kind: Piece }) {
  const color = kind === 'rest' || kind === 'cooldown' ? 1 : kind === 'warmup' ? 2 : kind === 'set' || kind === 'repeat' ? 5 : 3;
  return <svg aria-hidden="true" viewBox="0 0 30 22" width="30" height="22" fill={`var(--color-zone-${color})`}>
    {kind === 'set' || kind === 'repeat' ? <><path d="M1 21V6h5v15zm10 0V6h5v15zm10 0V6h5v15z" /><path d="M7 21v-5h3v5zm10 0v-5h3v5z" fill="var(--color-zone-1)" /></>
      : kind === 'ramp' || kind === 'warmup' ? <path d="M2 21v-5L28 6v15z" />
        : kind === 'cooldown' ? <path d="M2 21V8l26 9v4z" /> : <path d={kind === 'rest' ? 'M2 21v-6h26v6z' : 'M2 21V10h26v11z'} />}
  </svg>;
}

function Tune({ draft, ftp, onEdit }: {
  draft: CreatorDraft; ftp: number | null;
  onEdit: (label: string, action: (next: CreatorDraft) => void, options?: { key?: string }) => void;
}) {
  const main = rankedGroups(draft.items)[0];
  const efforts = main ? workSteps(main.node.items) : workSteps(draft.items);
  const length = Math.max(0, ...efforts.map((step) => step.duration));
  const power = efforts.length ? Math.round(efforts.reduce((sum, step) => sum + (step.start + step.end) / 2, 0) / efforts.length) : 0;
  const controls = [
    { key: 'reps', label: main?.node.items.some((node) => node.kind === 'repeat') ? 'Sets' : 'Reps', value: main ? `${main.node.reps}×` : '—', disabled: !main },
    { key: 'effort', label: 'Effort', value: power ? `${power}%` : '—', disabled: !power },
    { key: 'length', label: 'Effort length', value: length ? formatLength(length) : '—', disabled: !length },
  ];
  return <><h2>Tune</h2>
    {controls.map(({ key, label, value, disabled }) => <div className="creator-dial" key={key}>
      <span>{label}<small>{key === 'effort' && ftp && power ? `${Math.round(power * ftp / 100)} W` : main ? `Main set · ${repeatSummary(main.node)}` : key === 'length' ? 'Longest effort' : 'All efforts'}</small></span>
      <div className="creator-stepper">{[-1, 1].map((dir) => <button type="button" key={dir} disabled={disabled}
        aria-label={`${dir < 0 ? 'Less' : 'More'} ${label}`}
        onClick={() => onEdit(`Changed ${label.toLowerCase()}`, (next) => {
          const group = main ? next.items[main.index] : null;
          if (key === 'reps' && group?.kind === 'repeat') { group.reps = bumpField('reps', group.reps, dir); return; }
          const steps = workSteps(group?.kind === 'repeat' ? group.items : next.items);
          const targets = key === 'length' && !group ? steps.filter((step) => step.duration === length).slice(0, 1) : steps;
          for (const step of targets) {
            if (key === 'length') step.duration = bumpField('duration', step.duration, dir);
            else {
              step.start = Math.max(20, Math.min(200, step.start + dir));
              step.end = Math.max(20, Math.min(200, step.end + dir));
              step.legacy = undefined;
            }
          }
        }, { key })}>{dir < 0 ? '−' : '+'}</button>)}<b>{value}</b></div>
    </div>)}
  </>;
}
