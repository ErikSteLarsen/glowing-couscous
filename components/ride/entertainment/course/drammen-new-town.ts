import type { Landmark } from './drammen-landmark';
import { riddenBridges } from './drammen-bridges';
import { halls } from './drammen-halls';
import { longBridges } from './drammen-long-bridges';
import { towers } from './drammen-towers';
import { unionQuarter } from './drammen-union';
import { ypsilon } from './drammen-ypsilon';

export const newTown: readonly Landmark[] = [...riddenBridges, ypsilon, ...unionQuarter, ...towers, ...halls, ...longBridges];
