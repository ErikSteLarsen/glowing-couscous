import type { Landmark } from './drammen-landmark';
import { bragernesKirke } from './drammen-old-town-church';
import { brannvakt, fountain, kaserna, raadhus, raadhusAnnex, stage } from './drammen-old-town-square';
import { borsen, capjon, quayPavilion, rostock } from './drammen-old-town-square-sides';
import { theatre } from './drammen-old-town-theatre';
import { stromsoKirke, tangenKirke } from './drammen-old-town-churches';
import { stationHall, stationOld } from './drammen-old-town-station';
import { assidenKirke, stromsgodsetKirke } from './drammen-old-town-churches-west';
import { breweryEast, breweryWest } from './drammen-old-town-brewery';
import { bank, centralHotel, globus, gulskogen, marienlyst } from './drammen-old-town-stromso';
import { brickHotel } from './drammen-old-town-hotel';
import { brandengen, sentralbadet, tollbod, turnhallen } from './drammen-old-town-public';

export const oldTown: readonly Landmark[] = [
  bragernesKirke,
  raadhus,
  raadhusAnnex,
  brannvakt,
  kaserna,
  fountain,
  stage,
  borsen,
  quayPavilion,
  capjon,
  rostock,
  theatre,
  stromsoKirke,
  tangenKirke,
  stationOld,
  stationHall,
  centralHotel,
  stromsgodsetKirke,
  assidenKirke,
  breweryWest,
  breweryEast,
  bank,
  globus,
  brickHotel,
  gulskogen,
  marienlyst,
  turnhallen,
  brandengen,
  tollbod,
  sentralbadet,
];
