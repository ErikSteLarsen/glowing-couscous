import { getSafeCallbackPath } from './auth-callback.ts';
import { getWorkoutStartChoices, type WorkoutStartRuntime } from './workout-start.ts';

/**
 * Onboarding (`/athlete/welcome`): shown once to a new account, never to
 * accounts that existed before it. Persistence lives in `onboarding-service.ts`.
 */
export const ONBOARDING_PATH = '/athlete/welcome';

/** The FTP slider. It starts at `initial` unless the account already has an FTP. */
export const ONBOARDING_FTP = { min: 100, max: 450, step: 5, initial: 200 } as const;

export function isOnboardingFtp(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= ONBOARDING_FTP.min && value <= ONBOARDING_FTP.max && value % ONBOARDING_FTP.step === 0;
}

/**
 * Where Go to Home and Skip lead: an allowed sign-in continuation (a share or ride
 * link the account was created from), otherwise Home. Auth.js passes the
 * continuation as an absolute same-origin URL, so only its path is kept and checked.
 */
export function onboardingDestination(callbackUrl: unknown): string {
  let path = callbackUrl;
  if (typeof callbackUrl === 'string' && /^https?:\/\//i.test(callbackUrl)) {
    try {
      const url = new URL(callbackUrl);
      path = `${url.pathname}${url.search}`;
    } catch {
      path = null;
    }
  }
  return getSafeCallbackPath(path) ?? '/athlete';
}

/** Which way of following a workout to mark Recommended on this device, using the Start workout chooser's order. */
export function recommendedFollowMode(runtime: WorkoutStartRuntime): 'trainer' | 'timer' {
  const { recommended } = getWorkoutStartChoices({ sport: 'BIKING', status: 'planned', hasSteps: true }, runtime);
  return recommended?.mode === 'live' ? 'timer' : 'trainer';
}
