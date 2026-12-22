import { createContext } from 'react';
import { defaultLook } from '@/lib/ride/rider-look';

/** The account look stays the same across workout and view changes during a ride. */
export const RiderLookContext = createContext(defaultLook);
