import type { CourseMap } from './land';
import { lakesideAreas } from './lakeside-areas';
import { groundSights } from './lakeside-ground';
import { mountainSights } from './lakeside-mountain';
import { shoreSights } from './lakeside-shore';
import { valleySights } from './lakeside-valley';

const landmarks = [...shoreSights, ...mountainSights, ...valleySights];

export const lakeside: CourseMap = { areas: lakesideAreas, sights: [...landmarks, ...groundSights(landmarks)] };
