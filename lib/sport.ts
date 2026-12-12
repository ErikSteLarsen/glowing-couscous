/** TempoBuilder is cycling-only: every new workout and activity is a ride. */
export const RIDE_SPORT = 'BIKING';

/** Legacy rows may still carry another sport; lists filter them out and detail pages 404. */
export function isRideSport(sport: string | null | undefined): boolean {
  return sport === RIDE_SPORT;
}
