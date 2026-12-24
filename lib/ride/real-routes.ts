/** Every ride on real streets. Written by the map pipeline. */
import type { RealRoute } from './real-route.ts';
import { drammen } from './routes/drammen.ts';
import { hokksund } from './routes/hokksund.ts';
import { lillehammer } from './routes/lillehammer.ts';
import { grimstad } from './routes/grimstad.ts';
import { svelvik } from './routes/svelvik.ts';
import { holmestrand } from './routes/holmestrand.ts';
import { kongsberg } from './routes/kongsberg.ts';
import { lierbyen } from './routes/lierbyen.ts';
import { sande } from './routes/sande.ts';
import { slemmestad } from './routes/slemmestad.ts';
import { vikersund } from './routes/vikersund.ts';
import { asker } from './routes/asker.ts';
import { honefoss } from './routes/honefoss.ts';

export const REAL_ROUTES = {
  drammen,
  hokksund,
  lillehammer,
  grimstad,
  svelvik,
  holmestrand,
  kongsberg,
  lierbyen,
  sande,
  slemmestad,
  vikersund,
  asker,
  honefoss,
} as const satisfies Record<string, RealRoute>;

export type RealRouteId = keyof typeof REAL_ROUTES;
