/** Written by scripts/ride-import.mjs. */
import type { RealRoute } from './real-route.ts';
import { drammen } from './routes/drammen.ts';
import { route as ride_hokksund } from './routes/hokksund.ts';
import { route as ride_lillehammer } from './routes/lillehammer.ts';
import { route as ride_grimstad } from './routes/grimstad.ts';
import { route as ride_svelvik } from './routes/svelvik.ts';
import { route as ride_holmestrand } from './routes/holmestrand.ts';
import { route as ride_kongsberg } from './routes/kongsberg.ts';
import { route as ride_lierbyen } from './routes/lierbyen.ts';
import { route as ride_sande } from './routes/sande.ts';
import { route as ride_slemmestad } from './routes/slemmestad.ts';
import { route as ride_vikersund } from './routes/vikersund.ts';
import { route as ride_asker } from './routes/asker.ts';
import { route as ride_honefoss } from './routes/honefoss.ts';

export const REAL_ROUTES = {
  'drammen': drammen,
  'hokksund': ride_hokksund,
  'lillehammer': ride_lillehammer,
  'grimstad': ride_grimstad,
  'svelvik': ride_svelvik,
  'holmestrand': ride_holmestrand,
  'kongsberg': ride_kongsberg,
  'lierbyen': ride_lierbyen,
  'sande': ride_sande,
  'slemmestad': ride_slemmestad,
  'vikersund': ride_vikersund,
  'asker': ride_asker,
  'honefoss': ride_honefoss,
} as const satisfies Record<string, RealRoute>;

export type RealRouteId = keyof typeof REAL_ROUTES;
