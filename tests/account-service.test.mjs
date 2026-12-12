import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('account profile API keeps performance metrics in the account service and outside preferences', async () => {
  const root = process.cwd();
  const [service, route, profile] = await Promise.all([
    readFile(path.join(root, 'lib/account-service.ts'), 'utf8'),
    readFile(path.join(root, 'app/api/account/profile/route.ts'), 'utf8'),
    readFile(path.join(root, 'app/(app)/profile/ProfileClient.tsx'), 'utf8'),
  ]);
  assert.match(service, /performanceProfileJson/);
  assert.match(route, /accountService\.updateProfile/);
  assert.match(service, /validatePerformanceProfile/);
  assert.match(profile, /Training targets/);
  assert.match(profile, /Maximum heart rate/);
  assert.doesNotMatch(profile, /Running|Swimming|\bpace\b/);
  const profileMethod = service.slice(service.indexOf('async updateProfile'));
  assert.match(profileMethod, /performanceProfileJson: serializePerformanceProfile\(normalizePerformanceProfile\(performanceProfile\)\)/);
  assert.doesNotMatch(profileMethod, /prefsJson: JSON\.stringify\([^\n]*performanceProfile/);
});

test('Profile shows heart-rate and cycling rows and keeps validation and recovery visible', async () => {
  const root = process.cwd();
  const [profile, page] = await Promise.all([
    readFile(path.join(root, 'app/(app)/profile/ProfileClient.tsx'), 'utf8'),
    readFile(path.join(root, 'app/(app)/profile/page.tsx'), 'utf8'),
  ]);
  for (const section of ['heart-rate', 'cycling']) {
    assert.match(profile, new RegExp(`<TargetRow id="${section}"`), `${section} has its own row`);
  }
  assert.match(profile, /<AdvancedTargets id="cycling"/, 'threshold HR sits under Advanced targets');
  assert.match(profile, /id="training-metrics"/, 'the existing #training-metrics deep link still lands on the targets');
  assert.match(profile, /showError\(profileError\)/, 'validation errors open the section holding the field');
  assert.match(profile, /changedTargetSections\(savedSnapshot, recovered\.profile\)/, 'restored drafts open the sections they change');
  assert.match(page, /href="#account"/, 'Profile has a visible Account shortcut');
});
