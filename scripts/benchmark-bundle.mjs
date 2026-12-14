// Run after pnpm exec next build. All production client chunks, not a single route transfer.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const build = process.argv[2] ?? '.next';
if (!existsSync(join(build, 'BUILD_ID'))) throw new Error('Run pnpm exec next build first.');
const directory = join(build, 'static', 'chunks');
const files = readdirSync(directory, { recursive: true }).filter((name) => name.endsWith('.js'));
if (!files.length) throw new Error('No client chunks found.');
const chunks = files.map((name) => readFileSync(join(directory, name)));
console.log(JSON.stringify({
  chunks: chunks.length,
  jsBytes: chunks.reduce((total, chunk) => total + chunk.length, 0),
  gzipBytes: chunks.reduce((total, chunk) => total + gzipSync(chunk).length, 0),
}));
