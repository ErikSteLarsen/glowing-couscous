import type { RealRouteId } from '@/lib/ride/real-routes';

const maps = new Map<RealRouteId, Promise<string>>();

/** The map file of a ride on real streets, downloaded once and kept as text, so the course also opens without a connection. */
export function loadTownMap(id: RealRouteId): Promise<string> {
  const known = maps.get(id);
  if (known) return known;
  const map = fetch(`/courses/${id}.json`).then((response) => {
    if (!response.ok) throw new Error(`The map of ${id} did not load (${response.status})`);
    return response.text();
  }).catch((error: unknown) => {
    maps.delete(id);
    throw error;
  });
  maps.set(id, map);
  return map;
}
