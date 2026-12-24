// Fetches rides on real streets from the map project: pnpm ride:import <ride> [more rides] [--from <map project>]
// Rides that are here already come along in their newest version. The files are never edited here: lib/ride/rides.lock.json remembers them.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const LOCK = path.join(ROOT, 'lib/ride/rides.lock.json');
const ROUTE_LIST = 'lib/ride/real-routes.ts';
const LANDMARKS = 'components/ride/entertainment/course/landmarks/';
const LANDMARK_LIST = `${LANDMARKS}index.ts`;

const asked = process.argv.slice(2);
const option = asked.indexOf('--from');
const from = path.resolve(option < 0 ? path.join(ROOT, '../norway-map') : asked.splice(option, 2)[1]);
const source = path.join(from, 'app');

function stop(message) {
  console.error(message);
  process.exit(1);
}

function hash(content) {
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

function git(...words) {
  return execFileSync('git', ['-C', from, ...words], { encoding: 'utf8' }).trim();
}

/** The ride a file belongs to, if it belongs to one. */
function rideOf(file) {
  return /^(?:lib\/ride\/routes|public\/courses)\/([\w-]+)\.(?:ts|json)$/.exec(file)?.[1];
}

/** The place whose landmarks a file holds. */
function placeOf(file) {
  return file.startsWith(LANDMARKS) && file !== LANDMARK_LIST ? path.basename(file).split('.')[0] : undefined;
}

/** A list from the map project, without the lines of rides or places that stay there. */
function shortened(file, nameIn, keep) {
  const lines = readFileSync(path.join(source, file), 'utf8').split('\n');
  return Buffer.from(lines.filter((line) => {
    const name = nameIn(line);
    return !name || keep.has(name);
  }).join('\n'));
}

if (!existsSync(path.join(from, 'scripts/owned.mjs'))) stop(`There is no map project at ${from}. Say where it is: pnpm ride:import <ride> --from <folder>`);
const { OWNED } = await import(path.join(from, 'scripts/owned.mjs'));
const before = existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, 'utf8')) : { rides: [], files: {} };

const edited = Object.entries(before.files).filter(([file, sum]) => existsSync(path.join(ROOT, file)) && hash(readFileSync(path.join(ROOT, file))) !== sum);
if (edited.length) stop(`Changed by hand here, so nothing was fetched:\n  ${edited.map(([file]) => file).join('\n  ')}\nMake the change in the map project instead, and put these back with git.`);

const { REAL_ROUTES } = await import(path.join(source, ROUTE_LIST));
const made = Object.keys(REAL_ROUTES);
const unknown = asked.filter((ride) => !made.includes(ride));
if (unknown.length) stop(`Not made yet: ${unknown.join(', ')}. Rides in the map project: ${made.join(', ')}`);
const rides = made.filter((ride) => before.rides.includes(ride) || asked.includes(ride));
if (!rides.length) stop(`Name a ride. Rides in the map project: ${made.join(', ')}`);
const places = new Set(rides.map((ride) => JSON.parse(readFileSync(path.join(from, 'norway/routes', `${ride}.json`), 'utf8')).area));

const wanted = new Map();
for (const file of readdirSync(source, { recursive: true }).filter((name) => OWNED.test(name))) {
  const ride = rideOf(file), place = placeOf(file);
  if ((ride && !rides.includes(ride)) || (place && !places.has(place))) continue;
  wanted.set(file, readFileSync(path.join(source, file)));
}
// `import { x } from './routes/x.ts'` and `  x,`
wanted.set(ROUTE_LIST, shortened(ROUTE_LIST, (line) => /'\.\/routes\/([\w-]+)\.ts'|^ {2}'?([\w-]+)'?(?:: \w+)?,$/.exec(line)?.slice(1).find(Boolean), new Set(rides)));
// `  { id: 'x', origin: ...`
wanted.set(LANDMARK_LIST, shortened(LANDMARK_LIST, (line) => /^ {2}\{ id: '([\w-]+)'/.exec(line)?.[1], places));

let changed = 0;
for (const [file, content] of wanted) {
  const target = path.join(ROOT, file);
  if (existsSync(target) && readFileSync(target).equals(content)) continue;
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
  changed++;
}
for (const file of Object.keys(before.files).filter((name) => !wanted.has(name))) {
  rmSync(path.join(ROOT, file), { force: true });
  changed++;
}

const files = Object.fromEntries([...wanted.keys()].sort().map((file) => [file, hash(wanted.get(file))]));
const commit = git('rev-parse', 'HEAD') + (git('status', '--porcelain', 'app') ? ' and later changes' : '');
writeFileSync(LOCK, `${JSON.stringify({ commit, rides, files }, null, 2)}\n`);
console.log(`${rides.length} rides: ${rides.join(', ')}. ${changed} files changed.\nNext: pnpm verify`);
