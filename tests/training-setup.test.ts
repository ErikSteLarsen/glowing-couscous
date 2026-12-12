import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyPerformanceProfile, validatePerformanceProfile } from '../lib/performance-profile.ts';
import { getTrainingSetupTarget } from '../lib/training-setup.ts';

test('setup links to maximum heart rate first, then FTP', () => {
  const profile = createEmptyPerformanceProfile();
  assert.equal(getTrainingSetupTarget(profile), 'heart-rate');
  profile.heartRateMaxBpm = 190;
  assert.equal(getTrainingSetupTarget(profile), 'cycling');
  profile.cycling.ftpWatts = 250;
  assert.equal(getTrainingSetupTarget(profile), null);
});

test('profile saves refuse malformed cycling targets', () => {
  const profile = createEmptyPerformanceProfile();
  profile.cycling.ftpWatts = -10;
  assert.match(validatePerformanceProfile(profile)!, /Cycling FTP/);
  profile.cycling.ftpWatts = 250;
  profile.cycling.thresholdHrBpm = 400;
  assert.match(validatePerformanceProfile(profile)!, /Cycling threshold heart rate/);
});
