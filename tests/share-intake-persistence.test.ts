import test from 'node:test';
import assert from 'node:assert/strict';
import { createShareLinkService } from '../lib/share-link-service.ts';
import { createWorkoutLibraryService } from '../lib/workout-library-service.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('shared copies persist independently in the correct recipient workspace in PostgreSQL', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const owner = await db.user.create({ data: { email: 'source@example.test' } });
    const athlete = await db.user.create({ data: { email: 'recipient@example.test' } });
    const source = await db.session.create({ data: {
      athleteId: owner.id, title: 'Shared short interval', sport: 'RUNNING', source: 'athlete-library',
      athleteNotes: 'Private source note',
      blocks: { create: [{ kind: 'work', zone: 4, durationSec: 20, sortOrder: 0 }] },
    } });
    const service = createShareLinkService({
      db,
      workoutLibraryPersistence: createWorkoutLibraryService({ db }),
    });
    const created = await service.createForUser(owner.id, 'session', source.id);
    assert.ok(created.ok);
    const token = created.url.split('/').at(-1);
    assert.ok(token);
    const input = {
      title: 'Recipient interval',
      scheduledDate: '2026-11-10',
      athleteId: owner.id,
      templateId: 999,
      athleteNotes: 'Private injected note',
    };
    const libraryCopy = await service.saveLibraryCopy(athlete.id, token, input);
    assert.ok(libraryCopy.ok);
    const saved = await db.session.findUniqueOrThrow({ where: { id: libraryCopy.sessionIds[0] }, include: { blocks: true } });
    assert.equal(saved.athleteId, athlete.id);
    assert.equal(saved.date, null);
    assert.equal(saved.blocks[0].durationSec, 20);
    assert.equal(saved.templateId, null);
    assert.equal(saved.athleteNotes, null);
    assert.ok((await createWorkoutLibraryService({ db }).listForOwner(athlete.id)).some((workout) => workout.id === saved.id));

    await db.session.update({ where: { id: source.id }, data: { title: 'Changed source', blocks: { updateMany: { where: {}, data: { durationSec: 600 } } } } });
    assert.equal((await service.loadPreview(token))?.title, 'Shared short interval');
  });
});
