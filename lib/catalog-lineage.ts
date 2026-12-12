import type { Session } from '@prisma/client';

export type CatalogLineage = Pick<Session, 'catalogWorkoutSlug'>;

export function catalogLineageOf({ catalogWorkoutSlug }: CatalogLineage): CatalogLineage {
  return { catalogWorkoutSlug };
}
