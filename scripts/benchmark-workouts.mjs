// Node 26. Uses the same isolated PostgreSQL schema and URL guard as the database tests.
import assert from 'node:assert/strict';
import { withDisposableDatabase } from '../tests/disposable-postgres.ts';
import { createWorkoutLibraryService, ownedWorkoutWhere } from '../lib/workout-library-service.ts';
import { templates } from '../lib/workout-creator/presets.ts';
import { serializeCreatorTree } from '../lib/workout-creator/tree.ts';
import { toOwnedWorkoutCard } from '../lib/workout-card.ts';

await withDisposableDatabase(async (db) => {
  const { id } = await db.user.create({ data: { email: 'benchmark@example.test' } });
  const library = createWorkoutLibraryService({ db });
  for (let i = 0; i < 120; i++) {
    const template = templates[i % templates.length];
    const result = await library.saveForOwner(id, {
      title: template.name + ' ' + i, summary: template.description,
      structureJson: serializeCreatorTree({ items: template.items() }),
    });
    assert.ok(result.ok);
  }

  const readers = {
    full: () => db.session.findMany({
      where: ownedWorkoutWhere(id),
      include: { blocks: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    }),
    list: () => library.listForOwner(id),
  };
  const cards = (rows) => rows.map((row) => toOwnedWorkoutCard(row, null));
  const expected = cards(await readers.full());
  assert.equal(expected.length, 120);
  assert.deepEqual(cards(await readers.list()), expected);
  const timings = { full: [], list: [] };
  const sizes = {};
  for (let run = 0; run < 11; run++) {
    for (const name of run % 2 ? ['full', 'list'] : ['list', 'full']) {
      const start = performance.now();
      const rows = await readers[name]();
      timings[name].push(performance.now() - start);
      sizes[name] = Buffer.byteLength(JSON.stringify(rows));
    }
  }
  // JSON bytes describe materialized records, not PostgreSQL wire traffic.
  console.table(Object.keys(readers).map((name) => ({
    reader: name, workouts: expected.length, recordJsonBytes: sizes[name],
    cardJsonBytes: Buffer.byteLength(JSON.stringify(expected)),
    medianReadMs: timings[name].sort((a, b) => a - b)[5].toFixed(2),
  })));
});
