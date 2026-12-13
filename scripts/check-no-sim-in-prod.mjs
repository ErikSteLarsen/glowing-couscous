#!/usr/bin/env node
// Run after `pnpm exec next build`: fails when the development device simulator leaked into the
// production client bundle or the server output. Usage: pnpm check:no-sim-in-prod [-- <build dir>]
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Strings that exist only in the simulator sources.
export const SIMULATOR_MARKERS = [
  'SIM KICKR', 'SIM HRM', 'SIM CAD', 'SIM Power Meter', '__tempoSim', 'tempo-dev-sim', 'TEMPO_DEVICE_SIM',
  'dev-sim/', 'sim-kickr', 'Procedure already in progress', 'Web Bluetooth API globally disabled', 'Simulator code',
];

function* files(directory) {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    const info = statSync(path);
    if (info.isDirectory()) yield* files(path);
    else if (/\.(js|mjs|cjs|html|json|css|txt|rsc)$/.test(entry)) yield path;
  }
}

export function findSimulatorTraces(root, markers = SIMULATOR_MARKERS) {
  const hits = [];
  for (const file of files(root)) {
    const text = readFileSync(file, 'utf8');
    for (const marker of markers) if (text.includes(marker)) hits.push({ file, marker });
  }
  return hits;
}

const invokedDirectly = Boolean(process.argv[1]) && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);

if (invokedDirectly) {
  const build = process.argv.slice(2).find((arg) => arg !== '--') ?? '.next';
  // Client bundles are what ships to browsers; the server output must not mention the simulator either.
  const targets = ['static', 'server'].map((name) => join(build, name)).filter((path) => { try { return statSync(path).isDirectory(); } catch { return false; } });
  if (targets.length === 0 || !existsSync(join(build, 'BUILD_ID'))) { console.error(`No production build in ${build}. Run pnpm exec next build first.`); process.exit(2); }
  const scanned = targets.reduce((count, target) => count + [...files(target)].length, 0);
  if (scanned === 0) { console.error(`The build in ${build} has no files to check.`); process.exit(2); }
  const hits = targets.flatMap((target) => findSimulatorTraces(target));
  if (hits.length) {
    for (const { file, marker } of hits.slice(0, 20)) console.error(`FOUND "${marker}" in ${file}`);
    console.error(`Simulator code is present in the production build (${hits.length} hits).`);
    process.exit(1);
  }
  console.log(`No simulator strings in ${scanned} files under ${targets.join(', ')}.`);
}
