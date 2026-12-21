import type { VirtualCourse } from '@/lib/ride/virtual-course';
import type { CourseMap } from './land';
import { delivery } from './delivery';
import { lakeside } from './lakeside';
import { riverside } from './riverside';

const maps: Record<string, CourseMap> = { 'Lakeside Loop': lakeside, 'Riverside Flats': riverside, 'Special Delivery': delivery };

export function courseMap(course: VirtualCourse): CourseMap {
  return maps[course.name] ?? lakeside;
}
