'use client';

import { lazy, Suspense, type ComponentType } from 'react';
import type { RideTogether } from './use-ride-together';

/** Fetched only once there is company. A failed download leaves the ride as it is without them. */
function whenNeeded<Props>(load: () => Promise<ComponentType<Props>>) {
  return lazy<ComponentType<Props>>(() => load().catch((): ComponentType<Props> => () => null).then((component) => ({ default: component })));
}
const RidersPanel = whenNeeded(() => import('./NearbyRiders').then((module) => module.NearbyRiders));
const Chat = whenNeeded(() => import('./RideChat').then((module) => module.RideChat));

/** The rider is connected and someone else rides the same course. */
export function hasCompany(together: RideTogether | null): together is RideTogether {
  return together !== null && together.state === 'online' && together.riding > 1;
}

export function CompanyRiders({ together }: { together: RideTogether }) {
  return <Suspense fallback={null}><RidersPanel together={together} /></Suspense>;
}

export function CompanyChat({ together }: { together: RideTogether }) {
  return <Suspense fallback={null}><Chat link={together.link} /></Suspense>;
}
