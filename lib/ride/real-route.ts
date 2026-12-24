/** A ride on real streets. The road is stored as bends and climbs every four metres, see `realCourse`. */
export type RealRoute = {
  id: string;
  name: string;
  description: string;
  /** The start, east and north in EPSG:25833 metres. */
  origin: readonly [east: number, north: number];
  road: { lengthM: number; heading: number; turn: number; startM: number; curves: string; climbs: string; /** Centimetres in one step of `climbs`, 1 unless the hills are steep. */ climbCm?: number };
  /** Rivers, lakes and sea for the small course map: an SVG path in metres from the start. */
  water: string;
};
