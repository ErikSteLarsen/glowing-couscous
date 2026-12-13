import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let trainer;
const { outputFiles } = await build({
  entryPoints: ['components/ride-home/SetupGuide.tsx'],
  bundle: true,
  write: false,
  format: 'cjs',
  jsx: 'automatic',
  packages: 'external',
  plugins: [{
    name: 'setup-guide-fixtures',
    setup({ onResolve, onLoad }) {
      onResolve({ filter: /^(@\/lib\/ride\/paired-trainer|@\/components\/ui)$/ },
        ({ path }) => ({ path, namespace: 'fixture' }));
      onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
        contents: path === '@/lib/ride/paired-trainer'
          ? 'export const usePairedTrainer = () => readTrainer();'
          : "export const buttonFocusClassName = '';",
      }));
    },
  }],
});
const bundle = { exports: {} };
new Function('require', 'module', 'exports', 'readTrainer', outputFiles[0].text)(
  createRequire(import.meta.url), bundle, bundle.exports, () => trainer,
);
const { SetupGuide } = bundle.exports;

test('the setup guide shows each incomplete total and disappears at three done', () => {
  for (const count of [0, 1, 2, 3]) {
    trainer = count === 3 ? { id: 'trainer-1', name: 'Smart trainer', pairedAt: 1 } : null;
    const html = renderToStaticMarkup(createElement(SetupGuide, {
      ftpWatts: count >= 1 ? 250 : null,
      stravaConnected: count >= 2,
    }));
    if (count === 3) {
      assert.equal(html, '');
    } else {
      assert.match(html, new RegExp(`${count} of 3 done`));
      assert.equal(html.match(/\(done\)/g)?.length ?? 0, count);
    }
  }
});
