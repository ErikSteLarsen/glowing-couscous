import type { Session } from './generated/prisma/client.ts';

export type CatalogLineage = Pick<Session, 'catalogWorkoutSlug'>;

export function catalogLineageOf({ catalogWorkoutSlug }: CatalogLineage): CatalogLineage {
  return { catalogWorkoutSlug };
}
