import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountService } from '../lib/account-service.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { defaultLook } from '../lib/ride/rider-look.ts';
import { createRideWorkoutService } from '../lib/ride/ride-workout-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('the owner’s saved look reaches free and workout rides, and leaves with the account', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async db => {
    const account = createAccountService({ db });
    const rides = createRideWorkoutService({ athlete: createAthleteService({ db }) });
    const owner = await db.user.create({ data: { email: 'mara@demo.local' } });
    const other = await db.user.create({ data: { email: 'jonas@demo.local' } });
    const workout = await db.session.create({ data: {
      athleteId: owner.id, source: 'athlete-started', title: 'Intervals',
      blocks: { create: { kind: 'work', sortOrder: 0, zone: 2, durationSec: 60 } },
    } });
    const look = { ...defaultLook, body: 'female', frontWheel: 'standard', jersey: 'forest' };
    assert.equal(await account.saveRiderLook(owner.id, look), true);
    assert.equal(await account.saveRiderLook(owner.id, { ...look, rearWheel: 'disc' }), false);
    assert.deepEqual((await account.getAccount(owner.id))?.riderLook, look);
    assert.deepEqual((await account.getAccount(other.id))?.riderLook, defaultLook);
    const ride = await rides.load(owner.id, workout.id);
    assert.ok(ride.ok);
    assert.deepEqual(ride.riderLook, look);
    assert.deepEqual(await rides.load(other.id, workout.id), { ok: false, reason: 'missing' });
    await db.user.delete({ where: { id: owner.id } });
    assert.equal(await account.getAccount(owner.id), null);
  });
});
