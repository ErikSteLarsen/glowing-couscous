// Authoring only. Builds and tests read the checked-in files without a map checkout.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const root = path.resolve(import.meta.dirname, '..');
const lock = 'lib/ride/rides.lock.json';
const registry = 'lib/ride/real-routes.ts';
const landmarks = 'components/ride/entertainment/course/landmarks';
const index = `${landmarks}/index.ts`;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const before = JSON.parse(read(lock));

function stop(message) {
  console.error(message);
  process.exitCode = 1;
}

function routes(ids) {
  const key = (id) => id === 'drammen' ? id : `ride_${id.replaceAll('-', '_')}`;
  return [
    '/** Written by scripts/ride-import.mjs. */',
    "import type { RealRoute } from './real-route.ts';",
    ...ids.map((id) => `import { ${id === 'drammen' ? id : 'route as ' + key(id)} } from './routes/${id}.ts';`),
    '', 'export const REAL_ROUTES = {',
    ...ids.map((id) => `  '${id}': ${key(id)},`),
    '} as const satisfies Record<string, RealRoute>;', '', 'export type RealRouteId = keyof typeof REAL_ROUTES;', '',
  ].join('\n');
}

function install(folder, area, id, make) {
  const bundle = (file) => readFileSync(path.join(folder, file), 'utf8');
  const route = JSON.parse(bundle('route.json'));
  const scene = bundle('scene.json');
  const loop = JSON.parse(bundle('loop.json'));
  if (route.id !== id || loop.id !== id || loop.area !== area || !loop.legs?.length ||
      !JSON.parse(scene).credit?.includes('OpenStreetMap contributors (ODbL)')) {
    throw new Error('Unexpected map bundle or missing attribution.');
  }
  const rides = make ? [...before.rides, id] : before.rides;
  const files = { ...before.files };
  const changes = new Map([
    [registry, routes(rides)],
    [`public/courses/${id}.json`, scene],
    [`lib/ride/routes/${id}.ts`, `import type { RealRoute } from '../real-route.ts';\n\n/** Generated from lib/ride/loops/${id}.json. */\nexport const route: RealRoute = ${JSON.stringify(route, null, 2)};\n`],
  ]);
  if (make) changes.set(`lib/ride/loops/${id}.json`, bundle('loop.json'));

  let places = read(index);
  for (const place of JSON.parse(bundle('places.json'))) {
    if (!slug.test(place.id)) throw new Error('Invalid landmark area.');
    const imports = place.files.map((file) => {
      if (!file.startsWith(place.id + '.') || !/^[a-z0-9-]+\.[a-z]+\.ts$/.test(file)) throw new Error('Invalid landmark file.');
      changes.set(`${landmarks}/${file}`, bundle(`landmarks/${file}`));
      return `import('./${file.slice(0, -3)}')`;
    });
    const row = `  { id: '${place.id}', origin: [${place.origin.join(', ')}], box: [${place.box.join(', ')}], load: async () => ({ landmarks: (await Promise.all([${imports.join(', ')}])).flatMap(({ landmarks }) => landmarks) }) },`;
    const previous = places.split('\n').find((line) => line.startsWith(`  { id: '${place.id}',`));
    places = previous ? places.replace(previous, row) : places.replace(/\];\n$/, `${row}\n];\n`);
  }
  changes.set(index, places);

  for (const [file, content] of changes) {
    if (!files[file] && existsSync(path.join(root, file))) throw new Error(`Would overwrite ${file}.`);
    files[file] = hash(content);
  }
  changes.set(lock, JSON.stringify({ rides, files }, null, 2) + '\n');
  for (const [file, content] of changes) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    if (!existsSync(target) || read(file) !== content) writeFileSync(target, content);
  }
  console.log(`Added ${route.name} (${route.road.lengthM} m). Review the diff and run pnpm verify.`);
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      make: { type: 'boolean' }, from: { type: 'string' }, km: { type: 'string' },
      id: { type: 'string' }, name: { type: 'string' }, plan: { type: 'string' },
    },
  });
  const [input] = positionals;
  const { make, km } = values;
  if (positionals.length !== 1 || !slug.test(input) || (make ? !(Number(km) > 2 && Number(km) < 100) : km || values.name || values.id || values.plan)) {
    return stop('Use pnpm ride:make <area> --km N [--id slug] [--name title] [--plan 1] or pnpm ride:import <id>. Both accept --from <folder>.');
  }
  const id = make ? values.id ?? `${input}-${String(Number(km)).replace('.', '-')}km` : input;
  if (!slug.test(id) || /^\d+$/.test(id) || ['drammen', 'lakeside', 'riverside', 'world'].includes(id)) return stop('Choose a non-reserved lowercase id with letters, numbers and hyphens. Drammen is preserved by hand.');
  if (make && before.rides.includes(id)) return stop(`${id} already exists. Choose a different --id or refresh it with pnpm ride:import ${id}.`);
  if (!make && !before.rides.includes(id)) return stop(`Unknown ride ${id}. Use pnpm ride:make <area> --km N first.`);
  const from = path.resolve(values.from ?? process.env.NORWAY_MAP ?? path.join(root, '../norway-map'));
  if (!existsSync(path.join(from, 'pipeline/norway_map/export.py'))) {
    return stop('A current local norway-map checkout is required. Set NORWAY_MAP or pass --from <folder>. See docs/REAL-RIDES.md.');
  }
  const definition = `lib/ride/loops/${id}.json`;
  const area = make ? input : JSON.parse(read(definition)).area;
  const areaFile = path.join(from, 'norway/areas', area + '.json');
  if (!slug.test(area) || !existsSync(areaFile)) {
    return stop(`Area ${area} is not mapped. Map it in norway-map first with pnpm map go --place "Town".`);
  }
  const title = values.name ?? (make ? `${JSON.parse(readFileSync(areaFile, 'utf8')).name} ${Number(km)} km` : '');
  if (make && (!title.trim() || title.includes(' · '))) return stop('Choose a plain route name.');
  for (const [file, sum] of Object.entries(before.files)) {
    if (!existsSync(path.join(root, file)) || hash(read(file)) !== sum) return stop(`Generated file ${file} has local edits. Resolve them before importing.`);
  }
  const folder = mkdtempSync(path.join(tmpdir(), 'ride-'));
  try {
    const args = make
      ? ['--km', km, '--id', id, '--name', title]
      : ['--loop', path.join(root, definition)];
    if (values.plan) args.push('--plan', values.plan);
    const result = spawnSync('pnpm', ['map', 'export', area, ...args, '--out', folder], { cwd: from, stdio: 'inherit' });
    if (result.status !== 0) return stop('Loop export failed. No ride files were changed.');
    install(folder, area, id, make);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

main();
