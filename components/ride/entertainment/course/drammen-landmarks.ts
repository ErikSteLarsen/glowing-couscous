import { riddenBridges, riddenPaving } from './drammen-bridges';
import { newTown } from './drammen-new-town';
import { oldTown } from './drammen-old-town';
import type { LandmarkSet } from './town-landmarks';

export const drammenLandmarks: LandmarkSet = { landmarks: [...oldTown, ...newTown], ridden: riddenBridges, paving: riddenPaving };
