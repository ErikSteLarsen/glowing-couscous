import type { Session } from '@prisma/client';

export type CatalogLineage = Pick<Session, 'catalogWorkoutSlug' | 'catalogPlanSlug' | 'catalogPlanVersion'>;

export function catalogLineageOf({ catalogWorkoutSlug, catalogPlanSlug, catalogPlanVersion }: CatalogLineage): CatalogLineage {
  return { catalogWorkoutSlug, catalogPlanSlug, catalogPlanVersion };
}
