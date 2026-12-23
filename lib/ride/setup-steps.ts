/** Account steps first: they work on any device. Pairing comes last because it needs the trainer and a Bluetooth browser. */
export const setupSteps = [
  { id: 'ftp', title: 'Set your FTP', label: 'FTP' },
  { id: 'strava', title: 'Connect Strava', label: 'Strava' },
  { id: 'trainer', title: 'Pair your trainer', label: 'Trainer' },
] as const;

/** Online or Offline. Only offered where riding online exists, and never counted as unfinished setup afterwards. */
const onlineStep = { id: 'online', title: 'Ride online or offline', label: 'Online' } as const;

/** The steps of first-time setup. `online` is whether riding online exists here. */
export function setupFlow(online: boolean) {
  const [ftp, ...rest] = setupSteps;
  return online ? [ftp, onlineStep, ...rest] : [...setupSteps];
}

export type SetupStep = typeof setupSteps[number]['id'] | typeof onlineStep['id'];
export type SetupPage = SetupStep | 'done';

export function isSetupPage(step: string, online = false): step is SetupPage {
  return step === 'done' || setupFlow(online).some(({ id }) => id === step);
}

export function setupPath(step: SetupPage) {
  return `/athlete/setup/${step}`;
}

export function nextSetupStep(step: SetupStep, online = false): SetupPage {
  const steps = setupFlow(online);
  return steps[steps.findIndex(({ id }) => id === step) + 1]?.id ?? 'done';
}

export function setupCompletion(trainerPaired: boolean, ftpWatts: number | null, stravaConnected: boolean) {
  return { trainer: trainerPaired, ftp: ftpWatts !== null, strava: stravaConnected };
}
