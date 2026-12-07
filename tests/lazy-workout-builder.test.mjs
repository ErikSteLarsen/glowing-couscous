// The shared lazy editor's markup, with a stand-in for the builder it downloads.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';
import { createElement } from 'react';
import { prerender } from 'react-dom/static';

const stubs = {
  '@/components/WorkoutBuilder': "export const WorkoutBuilder = () => <p>builder</p>;",
  '@/components/ui': "export const secondaryButtonClassName = '';",
};

const { outputFiles } = await build({
  entryPoints: ['components/LazyWorkoutBuilder.tsx'],
  bundle: true,
  write: false,
  format: 'cjs',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime'],
  plugins: [{
    name: 'stubs',
    setup({ onResolve, onLoad }) {
      onResolve({ filter: /^@\// }, ({ path }) => ({ path, namespace: 'stub' }));
      onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) => ({ contents: stubs[path], loader: 'jsx' }));
    },
  }],
});
const bundle = { exports: {} };
new Function('require', 'module', 'exports', outputFiles[0].text)(createRequire(import.meta.url), bundle, bundle.exports);
const { LazyWorkoutBuilder } = bundle.exports;

async function markup(props) {
  const { prelude } = await prerender(createElement(LazyWorkoutBuilder, props));
  // Drop React's Suspense boundary comments.
  return (await new Response(prelude).text()).replace(/<!--.*?-->/g, '');
}

test('without disabled the builder has no wrapper, as on Workouts and session detail', async () => {
  assert.equal(await markup({}), '<p>builder</p>');
});

test('with disabled the builder sits in a fieldset, as on a shared workout', async () => {
  assert.equal(await markup({ disabled: false }), '<fieldset class="min-w-0"><p>builder</p></fieldset>');
  assert.equal(await markup({ disabled: true }), '<fieldset disabled="" class="min-w-0"><p>builder</p></fieldset>');
});
