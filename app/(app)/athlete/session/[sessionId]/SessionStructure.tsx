'use client';

import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Surface, buttonFocusClassName, formSelectClassName, sectionHeadingClassName } from '@/components/ui';
import { WorkoutProfile } from '@/components/WorkoutProfile';
import { formatDurationExact } from '@/lib/format-duration';
import { structureBlockLabel } from '@/lib/session-structure';
import type { WorkoutProfileBlock, WorkoutProfileModel } from '@/lib/workout-profile';

export type SessionStructureBlock = WorkoutProfileBlock & {
  id: number;
  label: string;
  reps: number | null;
  targetLabel: string | null;
  note: string | null;
  skipped: boolean;
};

type Selection = { block: number; step: number | null } | null;

const SelectionContext = createContext<{
  selection: Selection;
  select: (selection: NonNullable<Selection>) => void;
  detailsOpen: boolean;
  setDetailsOpen: (open: boolean) => void;
  panelId: string;
} | null>(null);

function useSelection() {
  const context = useContext(SelectionContext);
  if (!context) throw new Error('Session structure parts must be inside SessionStructureProvider.');
  return context;
}

/**
 * Shares the selected step between the overview profile and the Block details panel,
 * which sit in different grid cells so logging can come between them on small screens.
 */
export function SessionStructureProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<Selection>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const panelId = useId();
  return (
    <SelectionContext.Provider value={{
      selection,
      select: (next) => { setSelection(next); setDetailsOpen(true); },
      detailsOpen,
      setDetailsOpen,
      panelId,
    }}>
      {children}
    </SelectionContext.Provider>
  );
}

export function SessionWorkoutProfileCard({ model, header, ftpWatts, title, className, compact = false }: {
  model: WorkoutProfileModel<SessionStructureBlock>;
  header: ReactNode;
  ftpWatts: number | null;
  title: string;
  className?: string;
  compact?: boolean;
}) {
  const { selection, select, panelId } = useSelection();
  const Container = compact ? 'section' : Surface;
  return (
    <Container className={`min-w-0 ${compact ? 'space-y-3' : 'space-y-4'} ${className ?? ''}`}>
      {header}
      {model.steps.length ? (
        <>
          <WorkoutProfile
            model={model}
            ftpWatts={ftpWatts}
            chartHeight={compact ? 'compact' : 'regular'}
            label={`${title} workout profile`}
            selectedStep={selection?.step ?? null}
            onSelectStep={(step) => select({ block: model.steps[step].blockIndex, step })}
            controlsId={panelId}
          />
          <p className="text-[12px] text-[var(--text-secondary)]">
            Select a block to see its target and notes.
            {model.skippedCount ? ` ${model.skippedCount} skipped ${model.skippedCount === 1 ? 'block isn’t' : 'blocks aren’t'} shown.` : ''}
          </p>
        </>
      ) : <p className="text-[13px] text-[var(--text-secondary)]">{model.blocks.length ? 'Every block in this workout is skipped.' : 'This workout has no blocks.'}</p>}
    </Container>
  );
}

function chipStyle(block: Pick<SessionStructureBlock, 'kind' | 'zone'>): CSSProperties {
  if (block.kind === 'pause') return { backgroundColor: 'var(--sunken)', color: 'var(--text-secondary)' };
  const zone = Math.min(Math.max(block.zone, 1), 5);
  return { backgroundColor: `var(--color-zone-${zone}-tint)`, color: 'var(--text)' };
}

export function SessionBlockDetails({ model, className }: { model: WorkoutProfileModel<SessionStructureBlock>; className?: string }) {
  const { selection, select, detailsOpen, setDetailsOpen, panelId } = useSelection();
  const selectorId = useId();
  if (!model.blocks.length) return null;
  const block = selection ? model.blocks[selection.block] : null;
  const step = selection?.step !== null && selection?.step !== undefined ? model.steps[selection.step] : null;

  function chooseBlock(index: number) {
    const first = model.steps.findIndex((candidate) => candidate.blockIndex === index);
    select({ block: index, step: first >= 0 ? first : null });
  }

  return (
    <Surface className={`space-y-4 ${className ?? ''}`}>
      <button type="button" onClick={() => setDetailsOpen(!detailsOpen)} aria-expanded={detailsOpen} aria-controls={panelId}
        className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-[6px] text-left hover:bg-[var(--raised)] ${buttonFocusClassName}`}>
        <span className={sectionHeadingClassName}>Blocks</span>
        <ChevronDown size={18} className={`shrink-0 text-[var(--text-secondary)] ${detailsOpen ? 'rotate-180' : ''}`} />
      </button>
      <div id={panelId} hidden={!detailsOpen}>
        <div className="space-y-4 border-t border-[var(--border)] pt-4">
          <div>
            <label htmlFor={selectorId} className="block text-[12px] font-medium text-[var(--text-secondary)]">Block</label>
            <select id={selectorId} className={`mt-2 ${formSelectClassName}`} value={selection?.block ?? ''} onChange={(event) => chooseBlock(Number(event.target.value))}>
              {block ? null : <option value="" disabled>Choose a block</option>}
              {model.blocks.map((candidate, index) => <option key={candidate.id} value={index}>{index + 1}. {structureBlockLabel(candidate)}</option>)}
            </select>
          </div>
          {block ? (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex min-h-7 items-center rounded-full px-3 text-[12px] font-semibold" style={chipStyle(block)}>{block.kind === 'pause' ? 'Pause' : block.label}</span>
                {step?.repetition ? <span className="metric-text text-[12px] font-medium text-[var(--text-secondary)]">Rep {step.repetition.index} of {step.repetition.of}</span> : null}
                {block.skipped ? <span className="text-[12px] font-medium text-[var(--text-secondary)]">Skipped</span> : null}
              </div>
              <BlockPrescription block={block} />
              <p className="text-[12px] text-[var(--text-secondary)]">View only</p>
            </>
          ) : <p className="text-[13px] text-[var(--text-secondary)]">Select a block in the chart, or choose one above.</p>}
        </div>
      </div>
    </Surface>
  );
}

function BlockPrescription({ block, compact = false }: { block: SessionStructureBlock; compact?: boolean }) {
  const duration = formatDurationExact(block.durationSec * (block.reps ?? 1));
  const detail = block.reps && block.reps > 1 ? ` (${block.reps} × ${formatDurationExact(block.durationSec)})` : '';
  return (
    <>
      <dl className={`grid gap-4 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
        <div>
          <dt className="text-[12px] text-[var(--text-secondary)]">Duration</dt>
          <dd className="metric-text mt-1 text-[13px] font-semibold text-[var(--text)]">{duration}{detail}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-[var(--text-secondary)]">Target</dt>
          <dd className="mt-1 break-words text-[13px] font-semibold text-[var(--text)]">
            {block.targetLabel || 'No target'}
            {block.targetBasis && block.targetBasis !== block.targetLabel ? (
              <span className="mt-1 block text-[12px] font-normal text-[var(--text-secondary)]">{block.targetBasis}, based on your Profile</span>
            ) : null}
          </dd>
        </div>
      </dl>
      {block.note ? <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--text)]">{block.note}</p> : null}
    </>
  );
}

export function SessionBlockList({ model }: { model: WorkoutProfileModel<SessionStructureBlock> }) {
  const { selection, select, setDetailsOpen, detailsOpen, panelId } = useSelection();
  const selectedRow = useRef<HTMLLIElement>(null);
  const headingId = useId();
  const listId = useId();
  const activeBlock = detailsOpen ? selection?.block : undefined;
  // Collapsed by default; picking a block on the profile opens it so the details show.
  const [listOpen, setListOpen] = useState(false);
  const open = listOpen || activeBlock !== undefined;
  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' });
  }, [activeBlock]);

  if (!model.blocks.length) return null;

  return (
    <section aria-labelledby={headingId} id={panelId} className="space-y-2">
      <h3 id={headingId} className={sectionHeadingClassName}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => {
            if (open) setDetailsOpen(false);
            setListOpen(!open);
          }}
          className={`-mx-1.5 flex min-h-11 w-[calc(100%+0.75rem)] items-center justify-between gap-3 rounded-md px-1.5 text-left control-hover:bg-[var(--raised)] ${buttonFocusClassName}`}
        >
          <span>
            Blocks <span className="metric-text ml-1 text-sm font-normal text-[var(--text-muted)]">{model.blocks.length}</span>
          </span>
          <ChevronDown aria-hidden="true" size={16} className={`text-[var(--text-muted)] transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <ol id={listId} hidden={!open} className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {model.blocks.map((block, index) => {
          const expanded = activeBlock === index;
          const detailsId = `${panelId}-${block.id}`;
          const title = block.kind === 'warmup' ? 'Warm-up' : block.kind === 'cooldown' ? 'Cool-down'
            : block.kind === 'recovery' ? 'Recovery' : block.label.replace(/^Z[1-5] /, '');
          return (
            <li key={block.id} ref={expanded ? selectedRow : null}>
              <button type="button" aria-expanded={expanded} aria-controls={detailsId}
                onClick={() => {
                  if (expanded) setDetailsOpen(false);
                  else {
                    const step = model.steps.findIndex((candidate) => candidate.blockIndex === index);
                    select({ block: index, step: step >= 0 ? step : null });
                  }
                }}
                className={`grid min-h-11 w-full grid-cols-[0.25rem_2rem_minmax(0,1fr)_auto_auto] items-center gap-2.5 rounded-md px-1.5 py-2 text-left control-hover:bg-[var(--raised)] ${buttonFocusClassName}`}
              >
                {/* The zone stripe lets a long list read as easy and hard stretches at a glance. */}
                <span aria-hidden="true" className={`h-full min-h-5 rounded-full ${block.kind === 'pause' ? 'bg-[var(--border-strong)]' : `ink-zone-${Math.min(Math.max(block.zone, 1), 5)}`}`} />
                <span aria-hidden="true" className="flex h-5 items-center justify-center rounded text-xs font-semibold" style={chipStyle(block)}>
                  {block.kind === 'pause' ? '—' : `Z${block.zone}`}
                </span>
                <span className="text-sm font-medium">{title}
                  {block.kind === 'pause' ? null : <span className="sr-only">, zone {block.zone}</span>}
                  {block.skipped ? <span className="ml-2 text-xs text-[var(--text-muted)]">Skipped</span> : null}
                </span>
                <span className="metric-text text-xs text-[var(--text-secondary)]">
                  {block.reps && block.reps > 1 ? `${block.reps} × ` : ''}{formatDurationExact(block.durationSec)}
                </span>
                <ChevronDown aria-hidden="true" size={15} className={`text-[var(--text-muted)] ${expanded ? 'rotate-180' : ''}`} />
              </button>
              <div id={detailsId} hidden={!expanded}>
                {expanded ? <div className="space-y-3 px-2 pt-1 pb-3 sm:pl-[3.75rem]"><BlockPrescription block={block} compact /></div> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
