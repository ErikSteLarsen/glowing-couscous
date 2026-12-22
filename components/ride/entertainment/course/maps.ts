import type { VirtualCourse } from '@/lib/ride/virtual-course';
import type { CourseMap } from './land';
import { lakeside } from './lakeside';
import { riverside } from './riverside';
import { world } from './world';

const maps: Record<string, CourseMap> = { 'Lakeside Loop': lakeside, 'Riverside Flats': riverside, 'World Tour': world };

export function courseMap(course: VirtualCourse): CourseMap {
  return maps[course.name] ?? lakeside;
}
