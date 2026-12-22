export type NavItem = {
  label: string;

  href: string;
  matchPrefix: string;
  /** A trailing slash matches descendants only. */
  activeMatchPrefixes?: readonly string[];
  /** Matches only `href` itself, for a destination whose path is the parent of others. */
  exact?: boolean;
};

function getMatchPrefixes(item: NavItem) {
  return [item.matchPrefix, ...(item.activeMatchPrefixes ?? [])];
}

function matchesPath(pathname: string, item: NavItem) {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || getMatchPrefixes(item).some((prefix) => (
    prefix.endsWith('/')
      ? pathname.length > prefix.length && pathname.startsWith(prefix)
      : pathname === prefix || pathname.startsWith(prefix + '/')
  ));
}

function getMatchSpecificity(item: NavItem) {
  return Math.max(...getMatchPrefixes(item).map((prefix) => prefix.length));
}

export function getPrimaryNavigation() {
  return [
    { label: 'Home', href: '/athlete', matchPrefix: '/athlete', exact: true },
    { label: 'Workouts', href: '/athlete/workouts', matchPrefix: '/athlete/workouts', activeMatchPrefixes: ['/athlete/library/'] },
    { label: 'Activities', href: '/athlete/activity', matchPrefix: '/athlete/activity' },
  ] as const satisfies readonly NavItem[];
}

export function isFullScreenAthleteRoute(pathname: string) {
  return /^\/athlete\/(?:ride\/(?:\d+|free|send)|live\/\d+|setup\/[^/]+)\/?$/.test(pathname);
}

export const profileActions = [
  { label: 'Profile', href: '/profile', matchPrefix: '/profile' },
  { label: 'Settings', href: '/settings', matchPrefix: '/settings', hint: 'Strava, trainer and zones' },
  { label: 'Customize rider and bike', href: '/customize', matchPrefix: '/customize', hint: 'Clothes, colors and wheels' },
] as const;

export function isNavigationItemActive(pathname: string, item: NavItem, items: readonly NavItem[]) {
  if (!matchesPath(pathname, item)) {
    return false;
  }

  return !items.some(
    (candidate) =>
      candidate.href !== item.href &&
      getMatchSpecificity(candidate) > getMatchSpecificity(item) &&
      matchesPath(pathname, candidate),
  );
}

export function isProfileActionActive(
  pathname: string,
  action: (typeof profileActions)[number],
) {
  return pathname === action.href || pathname.startsWith(action.matchPrefix + '/');
}

/**
 * Back navigation: one resolver for every page below a top-level destination.
 * The target is the validated `from=` origin when the route allows it,
 * otherwise the route's hierarchical parent. Origins are an allowlist of keys,
 * never URLs, so `from=` cannot redirect off the app.
 */
const backDestinations = {
  home: { href: '/athlete', destination: 'Home' },
  activity: { href: '/athlete/activity', destination: 'My activities' },
  library: { href: '/athlete/workouts?tab=library', destination: 'Workouts' },
} as const;

export type BackOrigin = keyof typeof backDestinations;

const sessionOrigins = ['activity', 'home', 'library'] as const satisfies readonly BackOrigin[];

/** Allowed origins per route; the first entry is the hierarchical parent used without a valid origin. */
const backRoutes = {
  session: sessionOrigins,
  'session-live': sessionOrigins,
  'session-ride': sessionOrigins,
  'library-workout': ['library'],
} as const satisfies Record<string, readonly [BackOrigin, ...BackOrigin[]]>;

export type BackRoute = keyof typeof backRoutes;

export type BackRouteInput =
  | { route: 'session' | 'library-workout'; from?: string }
  | { route: 'session-live' | 'session-ride'; sessionId: number; from?: string };


export type BackTarget = { href: string; label: string; destination: string };

/** The origin when it is allowed for this route, otherwise null. */
export function parseBackOrigin<R extends BackRoute>(route: R, from: string | undefined): (typeof backRoutes)[R][number] | null {
  const allowed: readonly string[] = backRoutes[route];
  return from && allowed.includes(from) ? (from as (typeof backRoutes)[R][number]) : null;
}

/**
 * Adds `from=` to an in-app link (before any hash) when an origin is known.
 */
export function withBackOrigin(href: string, origin: BackOrigin | null): string {
  if (!origin) return href;
  const hashIndex = href.indexOf('#');
  const [path, hash] = hashIndex === -1 ? [href, ''] : [href.slice(0, hashIndex), href.slice(hashIndex)];
  return `${path}${path.includes('?') ? '&' : '?'}from=${origin}${hash}`;
}

function target(href: string, destination: string): BackTarget {
  return { href, destination, label: `Back to ${destination}` };
}

export function resolveBackTarget(input: BackRouteInput): BackTarget {
  const origin = parseBackOrigin(input.route, input.from);

  if (input.route === 'session-live' || input.route === 'session-ride') {
    return target(withBackOrigin(`/athlete/session/${input.sessionId}`, origin), 'Workout');
  }

  const key = origin ?? backRoutes[input.route][0];
  const { href, destination } = backDestinations[key];
  return target(href, destination);
}

/** Back from a started workout whose result has yet to be saved. */
export function resolveStartedBackTarget(from: string | undefined): BackTarget {
  const origin = parseBackOrigin('session', from);
  const { href, destination } = origin ? backDestinations[origin] : { href: '/athlete/workouts', destination: 'Workouts' };
  return target(href, destination);
}
