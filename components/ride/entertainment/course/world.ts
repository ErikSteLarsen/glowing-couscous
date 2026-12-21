import type { CourseMap } from './land';
import { worldEast } from './world-east';
import { worldWest } from './world-west';

/** Famous places from around the world, one after the other in an order no atlas would choose. */
export const world: CourseMap = { areas: [...worldWest.areas, ...worldEast.areas], sights: [...worldWest.sights, ...worldEast.sights] };
