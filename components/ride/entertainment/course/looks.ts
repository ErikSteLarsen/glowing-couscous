import { isRealRoute, type CourseId } from '@/lib/ride/virtual-course';
import type { RealRouteId } from '@/lib/ride/real-routes';
import type { CourseMap } from './land';
import { lakeside } from './lakeside';
import { morning, nordicEvening, sunset, type Mood } from './mood';
import { riverside } from './riverside';
import { world } from './world';

/** For a course on real map data: its town draws the land, so `countryside` must not build sections for it. */
const noInventedMap: CourseMap = { areas: [], sights: [] };

export type CourseLook = { mood: Mood; map: CourseMap };

const looks: Record<Exclude<CourseId, RealRouteId>, CourseLook> = {
  lakeside: { mood: sunset, map: lakeside },
  riverside: { mood: morning, map: riverside },
  world: { mood: sunset, map: world },
};
const realStreets: CourseLook = { mood: nordicEvening, map: noInventedMap };

/** The light and the scenery of a course. */
export function courseLook(id: CourseId): CourseLook {
  return isRealRoute(id) ? realStreets : looks[id];
}
