'use client';

import { useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { SearchField } from '@/components/tempobuilder/SearchField';
import { ActiveFilterChips, FilterChipGroup, FiltersButton, FiltersDialog, SortMenu } from '@/components/library/CollectionFilters';
import { compactSecondaryButtonClassName, EmptyState, ghostButtonClassName } from '@/components/ui';
import {
  CATALOG_SORTS, EMPTY_CATALOG_QUERY, DURATION_BUCKETS, listCatalogFilters,
  type CatalogQuery, type DurationBucket,
} from '@/lib/workout-catalog/query';

export type CollectionQueryUpdate = (patch: Partial<CatalogQuery>) => void;
/** Filters a tab's workouts can answer; chips for the others stay hidden there. */
export type CollectionFilterKind = 'category' | 'duration' | 'level' | 'tag' | 'tss' | 'if';

export const toggleValue = <T extends string>(values: readonly T[], value: T): T[] => values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];


/** Search or a filter this tab supports is narrowing the list. */
function collectionFilters(query: CatalogQuery, filters: readonly CollectionFilterKind[], onChange: CollectionQueryUpdate) {
  const chips = listCatalogFilters(query).filter((chip) => filters.includes(chip.key.split(':')[0] as CollectionFilterKind));
  const active = chips.map((chip) => ({ key: chip.key, label: chip.label, onRemove: () => onChange(chip.remove) }));
  // Clearing touches only what this tab shows, so the other tab's hidden filters survive.
  const clearFilters: Partial<CatalogQuery> = Object.fromEntries(chips.flatMap((chip) =>
    Object.keys(chip.remove).map((key) => [key, EMPTY_CATALOG_QUERY[key as keyof CatalogQuery]]),
  ));
  return { active, filtered: Boolean(query.q.trim()) || active.length > 0, clearFilters, clearAll: { ...clearFilters, q: '' } };
}

export function CollectionControls({
  id, query, onChange, filters, searchLabel, resultCount, total, heading, nameSortLabel = 'Name', groups, action,
}: {
  id: string;
  query: CatalogQuery;
  onChange: CollectionQueryUpdate;
  filters: readonly CollectionFilterKind[];
  searchLabel: string;
  resultCount: number;
  total: number;
  /** Names the list for assistive tech, as the parent of group and card headings. */
  heading: string;
  nameSortLabel?: string;
  groups?: ReactNode;
  action?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { active, filtered, clearFilters, clearAll } = collectionFilters(query, filters, onChange);
  const sortOptions = CATALOG_SORTS.map((sort) => sort.id === 'name' ? { ...sort, label: nameSortLabel } : sort);
  const clearLabel = !active.length ? 'Clear search' : query.q.trim() ? 'Clear search and filters' : 'Clear filters';

  return (
    <>
      <div role="search" aria-label="Filter workouts" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SearchField value={query.q} onChange={(event) => onChange({ q: event.target.value })} label={searchLabel} placeholder="Search workouts" labelClassName="min-w-0 basis-full sm:flex-1 sm:max-w-md" className="max-md:min-h-11" maxLength={80} autoComplete="off" />
          <FiltersButton activeCount={active.length} onOpen={() => dialog.current?.showModal()} />
          <SortMenu value={query.sort} options={sortOptions} onChange={(sort) => onChange({ sort })} />
          {action ? <div className="ml-auto flex shrink-0 items-center">{action}</div> : null}
        </div>
        <ActiveFilterChips chips={active} />
      </div>

      <FiltersDialog
        dialogRef={dialog}
        titleId={`${id}-filters-title`}
        resultCount={resultCount}
        total={total}
        clearDisabled={active.length === 0}
        onClear={() => onChange(clearFilters)}
      >
        {groups}
        <FilterChipGroup legend="Length" options={DURATION_BUCKETS} selected={query.durations} onToggle={(bucket) => onChange({ durations: toggleValue<DurationBucket>(query.durations, bucket) })} />
      </FiltersDialog>

      <CollectionSummary heading={heading} action={filtered && resultCount > 0 ? (
        <button type="button" className={`${ghostButtonClassName('compact')} max-md:min-h-11`} onClick={() => onChange(clearAll)}>
          <X aria-hidden="true" size={14} strokeWidth={1.7} />{clearLabel}
        </button>
      ) : null}>
        {resultCount === total ? `${total} ${total === 1 ? 'workout' : 'workouts'}` : `${resultCount} of ${total} workouts`}
      </CollectionSummary>
    </>
  );
}

/** Empty list. With search or filters on it offers to clear them. */
export function CollectionEmpty({ query, onChange, filters, title, description, action }: {
  query: CatalogQuery;
  onChange: CollectionQueryUpdate;
  filters: readonly CollectionFilterKind[];
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { filtered, clearAll } = collectionFilters(query, filters, onChange);
  return (
    <EmptyState
      title={filtered ? 'No workouts match' : title}
      description={filtered ? 'Try a different search or adjust your filters.' : description}
      action={(
        <div className="flex flex-wrap justify-center gap-2">
          {filtered ? <button type="button" className={`${compactSecondaryButtonClassName} max-md:min-h-11`} onClick={() => onChange(clearAll)}>Clear search and filters</button> : null}
          {action}
        </div>
      )}
    />
  );
}

/** Result count under the toolbar, with an optional reset action on the right. */
function CollectionSummary({ heading, children, action }: { heading: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--border)] pb-3">
      <h2 className="sr-only">{heading}</h2>
      <p aria-live="polite" className="data text-[13px] text-[var(--text-muted)]">{children}</p>
      {action}
    </div>
  );
}
