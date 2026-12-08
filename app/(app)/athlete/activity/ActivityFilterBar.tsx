'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { SearchField } from '@/components/tempobuilder/SearchField';
import { formSelectClassName } from '@/components/ui';
import { createActivitySearch, type ActivityFilters } from '@/lib/activity-navigation';
import { getSportLabel, SPORT_OPTIONS, type SportType } from '@/lib/sport';

/** Search and sport for My activities. Both apply as you change them and stay in the URL. */
export function ActivityFilterBar({ filters }: { filters: ActivityFilters }) {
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

  // Links (Clear, source tabs, pages) and Back/forward are heard when they start: on a slow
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
    <div className="flex flex-col gap-2 sm:flex-row max-md:[&_:is(input,select)]:min-h-11">
      <SearchField
        label="Search activities"
        placeholder="Search by name"
        maxLength={100}
        value={query}
        onChange={(event) => search.type(event.target.value)}
        labelClassName="min-w-0 flex-1"
      />
      <label className="block sm:w-44">
        <span className="sr-only">Sport</span>
        <select value={filters.sport ?? ''} onChange={(event) => search.apply({ sport: (event.target.value || null) as SportType | null })} className={formSelectClassName}>
          <option value="">All sports</option>
          {SPORT_OPTIONS.map((sport) => <option key={sport} value={sport}>{getSportLabel(sport)}</option>)}
        </select>
      </label>
    </div>
  );
}
