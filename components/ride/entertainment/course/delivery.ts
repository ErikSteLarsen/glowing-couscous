import { withGroundLife } from './delivery-ground';
import { hotWorlds } from './delivery-hot';
import { landAndSea } from './delivery-land-and-sea';
import { spaceAndHome } from './delivery-space-and-home';
import type { CourseMap } from './land';

/** Ten worlds, and a snail with a letter that is always a little ahead. */
export const delivery: CourseMap = {
  areas: [...landAndSea.areas, ...hotWorlds.areas, ...spaceAndHome.areas],
  sights: withGroundLife([...landAndSea.sights, ...hotWorlds.sights, ...spaceAndHome.sights]),
};
