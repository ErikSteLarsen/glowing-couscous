import type { CourseMap } from './land';
import { lakesideAreas } from './lakeside-areas';
import { mountainSights } from './lakeside-mountain';
import { shoreSights } from './lakeside-shore';
import { valleySights } from './lakeside-valley';

export const lakeside: CourseMap = { areas: lakesideAreas, sights: [...shoreSights, ...mountainSights, ...valleySights] };
