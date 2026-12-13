import { ChevronDown } from 'lucide-react';
import { getSegmentedChoiceClassName, ghostButtonClassName, secondaryButtonClassName } from '@/components/ui';
import {
  createStep, creatorProfile, easyBetween, effortName, formatLength, formatWorkoutTime, stepName,
  type CreatorNode, type CreatorStep,
} from '@/lib/workout-creator/tree';
import { NumberEditor, TextEditor } from './CreatorFields';
import { nodeAt } from './creator-editing';
import { powerText, type Selection } from './CreatorChart';

export const kinds = { steady: 'Steady', ramp: 'Ramp', rest: 'Rest', free: 'Free ride' } as const;

export type RowAction = { label: string; run: () => void; disabled?: boolean; danger?: boolean; short?: string; slot?: 'nudge' | 'duplicate' };

export function pieceName(node: CreatorNode) {
  return node.kind === 'repeat' ? `Repeat ${node.reps}×` : stepName(node);
}

export function CreatorInspector({ node, selection, items, ftp, onEdit, onSelect, onAddInside, actions }: {
  node: CreatorNode;
  selection: Selection;
  items: CreatorNode[];
  ftp: number | null;
  onEdit: (label: string, action: (node: CreatorNode) => void, key?: string) => void;
  onSelect: (selection: Selection) => void;
  onAddInside: () => void;
  actions: RowAction[];
}) {
  const parentPaths = selection.path.slice(1).map((_, index) => selection.path.slice(0, index + 1));
  const inputFtp = ftp ?? 250;
  const stepEdit = (label: string, action: (step: CreatorStep) => void, key?: string) => onEdit(label, (step) => {
    if (step.kind === 'step') action(step);
  }, key);
  const scope = node.kind === 'step' ? kinds[node.type] : 'Repeat group';
  const sets = node.kind === 'repeat' && node.items.some((child) => child.kind === 'repeat');
  const between = sets ? 'sets' : 'reps';

  return <div className="creator-inspector">
    {parentPaths.length ? <div className="creator-crumbs">{parentPaths.map((path) => {
      const ancestor = nodeAt(items, path);
      return ancestor ? <button key={path.join('.')} type="button" className={ghostButtonClassName('compact')}
        onClick={() => onSelect({ path })}>{pieceName(ancestor)} <span aria-hidden="true">›</span></button> : null;
    })}</div> : null}
    <div className="creator-section-title"><h3>{pieceName(node)}</h3><span className="creator-muted">{scope}</span></div>
    {node.kind === 'repeat' ? <>
      <NumberEditor label="Repeat count" kind="reps" value={node.reps} ftp={inputFtp} onChange={(reps) => {
        onEdit('Changed reps', (group) => { if (group.kind === 'repeat') group.reps = reps; }, 'reps');
      }} />
      <label className="creator-check"><input type="checkbox" checked={Boolean(node.recovery)} onChange={(event) => {
        const checked = event.target.checked;
        onEdit(`${checked ? 'Added' : 'Removed'} rest between ${between}`, (group) => {
          if (group.kind === 'repeat') group.recovery = checked ? easyBetween(sets ? 300 : 120, sets ? 55 : 50) : undefined;
        });
      }} />Rest between {between}</label>
      {node.recovery ? <>
        <div className="creator-fields-pair">
          <NumberEditor label="Rest length" kind="duration" value={node.recovery.duration} ftp={inputFtp} onChange={(duration) => {
            onEdit('Changed rest length', (group) => { if (group.kind === 'repeat' && group.recovery) group.recovery.duration = duration; }, 'rest-length');
          }} />
          <NumberEditor label="Rest power" kind="power" value={node.recovery.power} ftp={inputFtp} onChange={(power) => {
            onEdit('Changed rest power', (group) => {
              if (group.kind === 'repeat' && group.recovery) {
                group.recovery.power = power;
                group.recovery.legacy = undefined;
              }
            }, 'rest-power');
          }} />
        </div>
        <label className="creator-check"><input type="checkbox" checked={node.recovery.afterLast} onChange={(event) => {
          const afterLast = event.target.checked;
          onEdit('Changed rest after last', (group) => { if (group.kind === 'repeat' && group.recovery) group.recovery.afterLast = afterLast; });
        }} />Also rest after the last {sets ? 'set' : 'rep'}</label>
      </> : null}
      <div className="creator-explain">
        {node.items.length ? `${node.items.map((child) => child.kind === 'repeat' ? pieceName(child) : `${formatLength(child.duration)} ${powerText(child, null)}`).join(' → ')}${node.recovery ? `, with ${formatLength(node.recovery.duration)} easy between ${between}` : ''} · ` : ''}
        {formatWorkoutTime(creatorProfile([node]).duration)} total
      </div>
      {node.items.length ? <div className="creator-sheet-children">{node.items.map((child, index) => <button
        key={index} type="button" className={secondaryButtonClassName} onClick={() => onSelect({ path: [...selection.path, index] })}
      >{pieceName(child)}{child.kind === 'step' ? ` · ${formatLength(child.duration)}` : ''}</button>)}</div> : null}
      <button type="button" className={ghostButtonClassName('compact')} onClick={onAddInside}>+ Add inside</button>
    </> : <>
      <NumberEditor label="Length" kind="duration" value={node.duration} ftp={inputFtp}
        onChange={(duration) => stepEdit('Changed length', (step) => { step.duration = duration; }, 'length')}>
        <small>Enter 8 for minutes, 45s, or 1:30.</small>
      </NumberEditor>
      {node.type === 'free' ? <p className="creator-explain">{node.legacy?.kind === 'pause' ? 'Recovery without a power target.' : 'Ride by feel with ERG off.'}</p>
        : node.type === 'ramp' ? <div className="creator-fields-pair">
          <NumberEditor label="Start power" kind="power" value={node.start} ftp={inputFtp}
            onChange={(start) => stepEdit('Changed start power', (step) => { step.start = start; step.legacy = undefined; }, 'start')}>
            {ftp ? <small>{Math.round(node.start * ftp / 100)} W</small> : null}
          </NumberEditor>
          <NumberEditor label="End power" kind="power" value={node.end} ftp={inputFtp}
            onChange={(end) => stepEdit('Changed end power', (step) => { step.end = end; step.legacy = undefined; }, 'end')}>
            {ftp ? <small>{Math.round(node.end * ftp / 100)} W</small> : null}
          </NumberEditor>
        </div> : <NumberEditor label="Power" kind="power" value={node.start} ftp={inputFtp}
          onChange={(power) => stepEdit('Changed power', (step) => { step.start = step.end = power; step.legacy = undefined; }, 'power')}>
          <small>{ftp ? `${Math.round(node.start * ftp / 100)} W · ` : ''}{effortName(node.start)}</small>
        </NumberEditor>}
      <div className="creator-field">
        <span>Kind</span>
        <div className="creator-segments" role="group" aria-label="Step kind">
          {(Object.keys(kinds) as CreatorStep['type'][]).map((kind) => <button
            type="button" key={kind} aria-pressed={node.type === kind} className={getSegmentedChoiceClassName(node.type === kind)}
            onClick={() => {
              if (node.type === kind) return;
              stepEdit(`Changed to ${kinds[kind].toLowerCase()}`, (step) => {
                const average = Math.round((step.start + step.end) / 10) * 5;
                const start = kind === 'ramp' && step.type === 'free' ? 50 : kind === 'rest' ? 50
                  : kind === 'free' ? 60 : step.type === 'free' || step.type === 'rest' ? 75 : average;
                Object.assign(step, createStep(kind, step.duration, start, kind === 'ramp' ? Math.min(200, start + 25) : start),
                  { legacy: undefined, phase: undefined, mode: step.mode === 'free' || kind === 'free' ? undefined : step.mode });
              });
            }}
          >{kinds[kind]}</button>)}
        </div>
      </div>
      {parentPaths.length ? <p className="creator-helper">
        Ridden {parentPaths.reduce((count, path) => {
          const ancestor = nodeAt(items, path);
          return count * (ancestor?.kind === 'repeat' ? ancestor.reps : 1);
        }, node.legacy?.reps ?? 1)} times.
      </p> : null}
      <details className="creator-options" open={node.cadence || node.cue || node.mode === 'resistance' ? true : undefined}>
        <summary><ChevronDown aria-hidden="true" size={14} /><span className="creator-options-label">Ride options</span> <small>{[node.cadence ? `${node.cadence} rpm` : 'Any cadence', node.type === 'free' ? null : node.mode === 'resistance' ? 'Resistance' : 'ERG', node.cue ? 'Cue set' : null].filter(Boolean).join(' · ')}</small></summary>
        <NumberEditor label="Cadence target" kind="cadence" value={node.cadence ?? 0} ftp={inputFtp}
          onChange={(cadence) => stepEdit('Changed cadence target', (step) => { step.cadence = cadence || undefined; }, 'cadence')} />
        {node.type !== 'free' ? <div className="creator-field">
          <span>Trainer control</span>
          <div className="creator-segments" role="group" aria-label="Trainer control">
            <button type="button" className={getSegmentedChoiceClassName(node.mode !== 'resistance')}
              aria-pressed={node.mode !== 'resistance'}
              onClick={() => { if (node.mode === 'resistance') stepEdit('Changed target to ERG power', (step) => { step.mode = undefined; }); }}>ERG power</button>
            <button type="button" className={getSegmentedChoiceClassName(node.mode === 'resistance')}
              aria-pressed={node.mode === 'resistance'}
              onClick={() => { if (node.mode !== 'resistance') stepEdit('Changed target to resistance', (step) => { step.mode = 'resistance'; }); }}>Resistance</button>
          </div>
          <small>{node.mode === 'resistance' ? 'The trainer sets fixed resistance. Adjust power with gears and cadence.' : 'The trainer holds the power for you.'}</small>
        </div> : null}
        <label className="creator-field"><span>Cue shown during the ride</span><TextEditor label="Ride cue" value={node.cue ?? ''}
          placeholder="e.g. Stay seated, smooth circles" maxLength={60} onCommit={(cue) => {
            if (cue !== (node.cue ?? '')) stepEdit(cue ? node.cue ? 'Changed ride cue' : 'Added ride cue' : 'Removed ride cue',
              (step) => { step.cue = cue || undefined; }, 'cue');
          }} /></label>
      </details>
    </>}
    <div className="creator-arrange" role="group" aria-label="Arrange">
      {actions.map((action) => <button key={action.label} type="button" className={secondaryButtonClassName}
        data-danger={action.danger || undefined} data-slot={action.slot} disabled={action.disabled} onClick={action.run}
        aria-label={action.short ? action.label : undefined} title={action.short ? action.label : undefined}>{action.short ?? action.label}</button>)}
    </div>
  </div>;
}
