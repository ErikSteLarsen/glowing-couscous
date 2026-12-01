import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const read = (relativePath: string) => readFile(path.join(root, relativePath), 'utf8');

test('libraries and session detail own editing while planners place sources', async () => {
  const [athletePlannerSource, athletePlanSource, templatesSource, composerSource] = await Promise.all([
    read('app/(app)/athlete/calendar/AddWorkoutDialog.tsx'),
    read('app/(app)/athlete/calendar/AddPlanDialog.tsx'),
    read('components/TrainingTemplatesClient.tsx'),
    read('components/WorkoutBuilder.tsx'),
  ]);

  assert.doesNotMatch(athletePlannerSource, /WorkoutBuilder/);
  assert.doesNotMatch(athletePlanSource, /WorkoutBuilder/);
  assert.doesNotMatch(templatesSource, /WorkoutBuilder/);
  assert.match(composerSource, /@dnd-kit/);
  assert.doesNotMatch(templatesSource, /type TemplateDraftBlock/);
});
