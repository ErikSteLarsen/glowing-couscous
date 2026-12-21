import type { Landmark } from './drammen-landmark';
import { bragernesKirke } from './drammen-old-town-church';
import { brannvakt, fountain, kaserna, raadhus, raadhusAnnex, stage } from './drammen-old-town-square';
import { borsen, capjon, quayPavilion, rostock } from './drammen-old-town-square-sides';
import { theatre } from './drammen-old-town-theatre';

export const oldTown: readonly Landmark[] = [bragernesKirke, raadhus, raadhusAnnex, brannvakt, kaserna, fountain, stage, borsen, quayPavilion, capjon, rostock, theatre];
