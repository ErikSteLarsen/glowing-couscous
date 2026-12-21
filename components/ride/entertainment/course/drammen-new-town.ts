import type { Landmark } from './drammen-landmark';
import { riddenBridges } from './drammen-bridges';
import { ypsilon } from './drammen-ypsilon';

export const newTown: readonly Landmark[] = [...riddenBridges, ypsilon];
