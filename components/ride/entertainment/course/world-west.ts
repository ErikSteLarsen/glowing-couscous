import type { CourseMap } from './land';
import { westAreas } from './world-west-areas';
import { gizaSights } from './world-west-giza';
import { goldenGateSights } from './world-west-golden-gate';
import { kyotoSights } from './world-west-kyoto';
import { lisbonSights } from './world-west-lisbon';
import { petraSights } from './world-west-petra';

export const worldWest: CourseMap = { areas: westAreas, sights: [...lisbonSights, ...gizaSights, ...kyotoSights, ...goldenGateSights, ...petraSights] };
