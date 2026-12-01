export const SPORT_OPTIONS = ['RUNNING', 'BIKING', 'SWIMMING', 'STRENGTH', 'STRETCHING', 'REST'] as const;

export type SportType = (typeof SPORT_OPTIONS)[number];

/** Sports a recorded or imported activity can have. */
export const ACTIVITY_SPORT_OPTIONS = ['RUNNING', 'BIKING', 'SWIMMING', 'STRENGTH', 'STRETCHING', 'OTHER'] as const;

const sportLabels: Record<SportType, string> = {
  RUNNING: 'Running',
  BIKING: 'Cycling',
  SWIMMING: 'Swimming',
  STRENGTH: 'Strength',
  STRETCHING: 'Stretching',
  REST: 'Rest',
};

export function getSportLabel(sportType: string) {
  if (sportType === 'OTHER') return 'Other';
  if (sportType === 'TRIATHLON') return 'Triathlon';
  return sportLabels[sportType as SportType] ?? sportType;
}
