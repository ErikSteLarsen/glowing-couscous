import { REAL_ROUTES } from '@/lib/ride/real-routes';
import { MAPPED } from './landmarks';
import type { Landmark } from './town-landmark';

/** Landmarks of one place, in metres from `origin`, east and north in EPSG:25833. */
export type LandmarkSet = {
  landmarks: readonly Landmark[];
  /** Bridges with the shape of one ride's road. Another ride that crosses them gets a plain bridge there. */
  ridden?: readonly Landmark[];
  /** Paving where those bridges land. */
  paving?: readonly Float32Array[];
};

/** A place with landmarks modelled by hand: its origin, the box they stand in (west, south, east, north), and its code. */
export type Place = { id: string; origin: readonly [number, number]; box: readonly [number, number, number, number]; load: () => Promise<LandmarkSet> };

const PLACES: readonly Place[] = [
  { id: 'drammen', origin: REAL_ROUTES.drammen.origin, box: [224000, 6628000, 236000, 6636000], load: () => import('./drammen-landmarks').then((module) => module.drammenLandmarks) },
  ...MAPPED,
];

/** Metres beyond a box within which its landmarks can still be seen. */
const SEEN = 1500;

/** The landmarks within `reach` metres of a place, moved to it as their origin. `ride` and `bridges`: the ride it is for, and the open map numbers of the bridges it rides over. */
export async function landmarksFor([east, north]: readonly [number, number], reach: number, bridges: readonly number[] = [], ride?: string) {
  const far = reach + SEEN;
  const near = PLACES.filter(({ box: [w, s, e, n] }) => east > w - far && east < e + far && north > s - far && north < n + far);
  const sets = await Promise.all(near.map(async (place) => ({ place, set: await place.load() })));
  const landmarks: Landmark[] = [], paving: Float32Array[] = [];
  for (const { place, set } of sets) {
    const [x, z] = [place.origin[0] - east, north - place.origin[1]];
    const here = (landmark: Landmark): Landmark => ({ ...landmark, at: [landmark.at[0] + x, landmark.at[1] + z] });
    // A bridge that this ride crosses has to follow its road, so it gets a plain one, unless it was modelled for this very road.
    const own = place.id === ride && set.ridden !== undefined;
    const stays = ({ replaces }: Landmark) => own || !replaces?.some((number) => bridges.includes(number));
    landmarks.push(...[...set.landmarks, ...(set.ridden ?? [])].filter(stays).map(here));
    if (own || !ride) paving.push(...(set.paving ?? []).map((line) => line.map((v, i) => v + (i % 2 ? z : x))));
  }
  return { landmarks, paving };
}
