'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { LayoutGrid, List } from 'lucide-react';
import { SortMenu } from '@/components/library/CollectionFilters';
import { SearchField } from '@/components/tempobuilder/SearchField';
import { activitySorts, activityViewCookie, createActivitySearch, type ActivityFilters } from '@/lib/activity-navigation';

/** The activity name search applies as you type and stays in the URL. */
export function ActivityFilterBar({ filters, view = 'cards' }: { filters: ActivityFilters; view?: 'cards' | 'list' }) {
  const router = useRouter();
  const [query, setQuery] = useState(filters.query);
  const [, startTransition] = useTransition();
  const [search] = useState(() => createActivitySearch(
    filters,
    (href) => startTransition(() => router.replace(href, { scroll: false })),
    setQuery,
  ));
  // The page's own address when it last showed `filters`; a history step that keeps it went nowhere.
  const shownLocation = useRef('');
  useEffect(() => {
    shownLocation.current = window.location.pathname + window.location.search;
    search.sync(filters);
  }, [search, filters]);

  // Links (Clear, activities, pages) and Back/forward are heard when they start: on a slow
  // connection the debounce would otherwise fire before the new URL arrives and replace it.
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download')) return;
      // A jump within this page, such as the skip link, goes nowhere else.
      if (link.hash && link.pathname === window.location.pathname && link.search === window.location.search) return;
      search.leave(new URL(link.href));
    }
    function onPopState() {
      if (window.location.pathname + window.location.search === shownLocation.current) return;
      search.leave(new URL(window.location.href));
    }
    // Capture: next/link cancels the event's default before it bubbles to the document.
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPopState);
    return () => {
      search.cancel();
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPopState);
    };
  }, [search]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 max-[370px]:[&>button]:px-2 max-[370px]:[&>button]:text-xs">
      <SearchField
        label="Search activities"
        placeholder="Search by name"
        maxLength={100}
        value={query}
        onChange={(event) => search.type(event.target.value)}
        labelClassName="min-w-0 grow basis-full sm:basis-40 max-md:[&_input]:min-h-11"
      />
      <SortMenu menuLabel="Sort activities" options={activitySorts} value={filters.sort} onChange={(sort) => search.sort(sort, query)} />
      <div role="group" aria-label="Activity view" className="flex rounded-xl border border-[var(--border-strong)] bg-[var(--field-surface)] p-0.5">
        {([['cards', 'Cards', LayoutGrid], ['list', 'List', List]] as const).map(([id, name, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={view === id}
            className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm max-[370px]:gap-1 max-[370px]:px-1 max-[370px]:text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text)] aria-pressed:bg-[var(--border-strong)] aria-pressed:text-[var(--text)] md:min-h-8 md:px-3"
            onClick={() => {
              document.cookie = `${activityViewCookie}=${id}; Path=/; Max-Age=31536000; SameSite=Lax`;
              router.refresh();
            }}
          >
            <Icon size={16} aria-hidden="true" />
            {name}
          </button>
        ))}
      </div>
    </div>
  );
}
