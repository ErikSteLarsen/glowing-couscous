/** Most riders online first. Routes with as many, and all of them when counts are unknown, keep their normal order. */
export function busiestFirst<Id extends string, Route extends { id: Id }>(routes: readonly Route[], riding: Partial<Record<Id, { count: number }>> = {}): Route[] {
  const riders = (route: Route) => riding[route.id]?.count ?? 0;
  return [...routes].sort((a, b) => riders(b) - riders(a));
}
