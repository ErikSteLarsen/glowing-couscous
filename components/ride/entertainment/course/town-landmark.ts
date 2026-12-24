import type { Frame, Shapes, Update } from './kit';

/** A building or bridge modelled by hand on its true footprint. */
export type Landmark = {
  name: string;
  /** Metres east and south of the map's origin. */
  at: readonly [x: number, z: number];
  /** Height of its ground above the sea. */
  base: number;
  /** Buildings and bridges of the open map that this one takes the place of. */
  replaces?: readonly number[];
  /** Metres from its middle to its farthest point. */
  reach: number;
  /** The frame has x to the east, z to the south and y up from the ground, in metres. */
  build: (k: Shapes, f: Frame) => void;
  /** Flags, trains or boats: built around (0, 0, 0) and placed by `update`, in the same frame. */
  moving?: ReadonlyArray<{ build: (k: Shapes, f: Frame) => void; update: Update }>;
};
