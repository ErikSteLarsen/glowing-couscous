import { COURSES, isCourseId, type CourseId } from './virtual-course.ts';

/** How a recorded ride's distance was worked out, saved with the activity for its labels. */
export type RideDistanceModel = {
  /** `power`: the bike model on the course; `trainer`: trainer speed only, because no power was reported. */
  source: 'power' | 'trainer';
  courseId: CourseId;
  /** Body weight the model used, kg. */
  riderKg: number;
};

export function parseRideDistanceModel(value: unknown): RideDistanceModel | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if ((record.source !== 'power' && record.source !== 'trainer') || !isCourseId(record.courseId)) return null;
  if (typeof record.riderKg !== 'number' || !Number.isFinite(record.riderKg) || record.riderKg < 30 || record.riderKg > 250) return null;
  return { source: record.source, courseId: record.courseId, riderKg: record.riderKg };
}

/** "Distance and elevation estimated from your power on Lakeside Loop". */
export function describeRideDistance(model: RideDistanceModel): string {
  const route = COURSES[model.courseId].name;
  return model.source === 'power'
    ? `Distance and elevation estimated from your power on ${route}`
    : `Distance from trainer speed on ${route}, because no power was recorded`;
}
