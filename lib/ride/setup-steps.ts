export const setupSteps = [
  { id: 'trainer', title: 'Pair your trainer', label: 'Trainer' },
  { id: 'ftp', title: 'Set your FTP', label: 'FTP' },
  { id: 'strava', title: 'Connect Strava', label: 'Strava' },
] as const;

export type SetupStep = typeof setupSteps[number]['id'];
export type SetupPage = SetupStep | 'done';

export function isSetupPage(step: string): step is SetupPage {
  return step === 'done' || setupSteps.some(({ id }) => id === step);
}

export function setupPath(step: SetupPage) {
  return `/athlete/setup/${step}`;
}

export function nextSetupStep(step: SetupStep): SetupPage {
  return setupSteps[setupSteps.findIndex(({ id }) => id === step) + 1]?.id ?? 'done';
}

export function setupCompletion(trainerPaired: boolean, ftpWatts: number | null, stravaConnected: boolean) {
  return { trainer: trainerPaired, ftp: ftpWatts !== null, strava: stravaConnected };
}
