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
    assert.equal(await account.saveRiderLook(owner.id, { ...look, frontWheel: 'disc' }), false);
    assert.deepEqual((await account.getAccount(owner.id, { includeLook: true }))?.riderLook, look);
    assert.deepEqual((await account.getAccount(other.id, { includeLook: true }))?.riderLook, defaultLook);
    const ride = await rides.load(owner.id, workout.id, { includeLook: true });
    assert.ok(ride.ok);
    assert.deepEqual(ride.riderLook, look);
    assert.deepEqual(await rides.load(other.id, workout.id), { ok: false, reason: 'missing' });
    await db.user.delete({ where: { id: owner.id } });
    assert.equal(await account.getAccount(owner.id), null);
  });
});

test('saving a look preserves the revision of an open Profile', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async db => {
    const account = createAccountService({ db });
    const owner = await db.user.create({ data: { email: 'mara@demo.local', updatedAt: new Date(0) } });
    assert.ok(await account.saveRiderLook(owner.id, { ...defaultLook, frame: 'white' }));
    assert.deepEqual((await account.getAccount(owner.id))?.updatedAt, owner.updatedAt);
    const result = await account.updateProfile(owner.id, { name: 'Mara', expectedUpdatedAt: owner.updatedAt.toISOString() });
    assert.ok(result.ok);
    assert.equal((await account.getAccount(owner.id, { includeLook: true }))?.riderLook?.frame, 'white');
  });
});

test('ordinary account reads and mid-ride workout loads do not need the look column', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async db => {
    const account = createAccountService({ db });
    const rides = createRideWorkoutService({ athlete: createAthleteService({ db }) });
    const owner = await db.user.create({ data: { email: 'mara@demo.local' } });
    const session = await db.session.create({ data: {
      athleteId: owner.id, source: 'athlete-started', title: 'Intervals',
      blocks: { create: { kind: 'work', sortOrder: 0, zone: 2, durationSec: 60 } },
    } });
    await db.$executeRaw`ALTER TABLE "User" RENAME COLUMN "riderLook" TO "unusedLook"`;
    assert.equal((await account.getAccount(owner.id))?.id, owner.id);
    assert.ok((await rides.load(owner.id, session.id)).ok);
  });
});
