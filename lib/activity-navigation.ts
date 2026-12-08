import { parseActivitySourceGroup, type ActivitySourceGroup } from './activity-source.ts';
import { SPORT_OPTIONS, type SportType } from './sport.ts';

export const ACTIVITY_PAGE_SIZE = 12;
const ACTIVITY_PATH = '/athlete/activity';
const SEARCH_DEBOUNCE_MS = 300;

export type ActivityFilters = {
  page: number;
  query: string;
  sport: SportType | null;
  /** Recorded here, imported, or logged by hand; null shows all. */
  source: ActivitySourceGroup | null;
};

export function parseActivityFilters(params: { page?: unknown; q?: unknown; sport?: unknown; source?: unknown }): ActivityFilters {
  const page = typeof params.page === 'string' && /^[1-9]\d{0,8}$/.test(params.page) ? Number(params.page) : 1;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
  const sport = SPORT_OPTIONS.find((option) => option === params.sport) ?? null;
  return { page, query, sport, source: parseActivitySourceGroup(params.source) };
}

/** The feed URL for `filters`; changing a filter passes page 1. */
export function getActivityHref(filters: ActivityFilters, page = filters.page) {
  const params = new URLSearchParams();
  if (filters.query) params.set('q', filters.query);
  if (filters.sport) params.set('sport', filters.sport);
  if (filters.source) params.set('source', filters.source);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return `${ACTIVITY_PATH}${query ? `?${query}` : ''}`;
}

/**
 * Owns the search field, the filters in the URL, the filters last asked for and the
 * search still waiting on its debounce. Any navigation made elsewhere cancels that search.
 */
export function createActivitySearch(
  initial: ActivityFilters,
  navigate: (href: string) => void,
  showDraft: (draft: string) => void,
) {
  let shown = initial;
  // Ahead of `shown` while a navigation loads, so a waiting search keeps a sport picked meanwhile.
  let requested = initial;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function cancel() {
    clearTimeout(timer);
  }
  function apply(next: Partial<ActivityFilters>) {
    requested = { ...requested, ...next };
    navigate(getActivityHref(requested, 1));
  }
  function adopt(filters: ActivityFilters) {
    cancel();
    requested = filters;
    showDraft(filters.query);
  }

  return {
    apply,
    cancel,
    type(draft: string) {
      cancel();
      showDraft(draft);
      if (draft.trim() === requested.query) return;
      timer = setTimeout(() => apply({ query: draft.trim().slice(0, 100) }), SEARCH_DEBOUNCE_MS);
    },
    /** A link or Back/forward is heading to `url`; it may take a while to load. */
    leave(url: URL) {
      if (url.pathname === ACTIVITY_PATH) adopt(parseActivityFilters(Object.fromEntries(url.searchParams)));
      else cancel();
    },
    /** The page now shows `filters`. */
    sync(filters: ActivityFilters) {
      const href = getActivityHref(filters, 1);
      const changed = href !== getActivityHref(shown, 1);
      shown = filters;
      if (changed && href !== getActivityHref(requested, 1)) adopt(filters);
    },
  };
}
