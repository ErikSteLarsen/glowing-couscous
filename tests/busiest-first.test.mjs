import assert from 'node:assert/strict';
import { test } from 'node:test';
import { busiestFirst } from '../lib/ride/busiest-first.ts';

const routes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

const ordered = riding => busiestFirst(routes, riding).map(route => route.id);

test('routes with most riders online come first, the rest in their normal order', () => {
  assert.deepEqual(ordered({ b: { count: 1 }, d: { count: 3 } }), ['d', 'b', 'a', 'c']);
  assert.deepEqual(ordered({ c: { count: 2 }, b: { count: 2 }, a: { count: 0 } }), ['b', 'c', 'a', 'd']);
  assert.deepEqual(ordered({}), ['a', 'b', 'c', 'd']);
});
