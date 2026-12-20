import { useMemo } from 'react';
import { COURSES, courseProfile, type CourseId } from '@/lib/ride/virtual-course';

const POINTS = 120;

/** A route's elevation. Every route shares one scale, so the flat one looks flat next to the hilly one. */
export function RouteProfile({ courseId, selected = true, filled = false, className }: {
  courseId: CourseId;
  selected?: boolean;
  /** Shade the ground under the line. */
  filled?: boolean;
  className: string;
}) {
  const path = useMemo(() => {
    const courses = Object.values(COURSES);
    const min = Math.min(...courses.map((entry) => entry.minElevationM));
    const max = Math.max(...courses.map((entry) => entry.maxElevationM));
    return courseProfile(POINTS, COURSES[courseId])
      .map((point, index) => `${index ? 'L' : 'M'}${((index * 200) / (POINTS - 1)).toFixed(1)} ${(36 - ((point.elevationM - min) / (max - min)) * 32).toFixed(1)}`)
      .join(' ');
  }, [courseId]);
  return (
    <svg aria-hidden="true" viewBox="0 0 200 40" preserveAspectRatio="none" className={className}>
      {filled ? <path d={`${path}L200 40L0 40Z`} fill="var(--brand-tint)" /> : null}
      <path d={path} fill="none" stroke={selected ? 'var(--brand)' : 'var(--text-muted)'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
