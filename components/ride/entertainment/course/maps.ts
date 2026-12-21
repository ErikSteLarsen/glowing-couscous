import type { VirtualCourse } from '@/lib/ride/virtual-course';
import type { CourseMap } from './land';
import { lakeside } from './lakeside';
import { riverside } from './riverside';

export function courseMap(course: VirtualCourse): CourseMap {
  return course.name === 'Riverside Flats' ? riverside : lakeside;
}
