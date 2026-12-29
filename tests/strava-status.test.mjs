import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const nothing = (...names) => names.map((name) => `export const ${name} = () => null;`).join('');
const children = (...names) => names.map((name) => `export const ${name} = ({ children }) => children ?? null;`).join('');
const stubs = {
  'next/link': 'export default ({ children }) => children ?? null;',
  'next/headers': 'export const cookies = async () => ({ get: () => ({ value: data.view }) });',
  'next/navigation': 'export const redirect = () => {}; export const notFound = () => {};',
  'next/server': 'export const after = () => {};',
  '@/lib/auth-session': 'export const getCurrentUser = async () => ({ id: 1 });',
  '@/lib/request-time-zone': "export const getRequestTimeZone = async () => 'UTC';",
  '@/lib/account-service': `export const accountService = {
    getAccount: async () => ({ performanceProfile: { cycling: { ftpWatts: null } } }),
    getControls: async () => ({ strava: { connected: data.connected } }),
  };`,
  '@/lib/athlete-service': 'export const athleteService = { loadActivityFeed: async () => data.feed, loadSessionDetail: async () => data.detail };',
  '@/lib/strava-post-service': 'export const stravaPostService = { loadForUser: async () => data.stravaPost };',
  '@/components/ui': `${children('PageShell', 'Surface', 'ActionLink', 'EmptyState')}${nothing('TopBar')}
    export const secondaryButtonClassName = ''; export const sectionHeadingClassName = ''; export const ghostButtonClassName = () => '';`,
  '@/components/library/WorkoutCard': children('WorkoutCard', 'WorkoutCardFooter', 'WorkoutCardGrid', 'WorkoutCardHeader', 'WorkoutCardMeta', 'WorkoutCardProfile', 'WorkoutCardSummary'),
  '@/components/LinkProgress': nothing('LinkProgress'),
  '@/components/UnsavedRidesNotice': nothing('UnsavedRidesNotice'),
  '@/components/PowerValue': nothing('PowerValue'),
  '@/components/ActivityCardTrace': nothing('ActivityCardTrace'),
  '@/components/tempo/MetricPair': nothing('MetricPair'),
  '@/components/tempo/SessionBlockBar': nothing('SessionBlockBar'),
  '@/components/tempo/MetricText': nothing('MetricText'),
  '@/components/tempo/StatusBadge': nothing('StatusBadge'),
  '@/components/RecordedActivityReview': nothing('RecordedActivityReview'),
  '@/components/SessionStructure': nothing('SessionBlockDetails', 'SessionStructureProvider', 'SessionWorkoutProfileCard'),
  '@/components/WorkoutStartChooser': nothing('WorkoutStartChooser'),
  '@/components/StravaPostAction': nothing('StravaPostAction'),
  './ActivityFilterBar': nothing('ActivityFilterBar'),
  './SessionActions': nothing('SessionHeaderActions'),
  './activity.module.css': 'export default {};',
};

let data;
/** The real page with its data and its other components replaced, leaving what it says about Strava. */
async function loadPage(entry) {
  const { outputFiles } = await build({
    entryPoints: [entry], bundle: true, write: false, format: 'cjs', jsx: 'automatic', packages: 'external',
    plugins: [{
      name: 'page-fixtures',
      setup({ onResolve, onLoad }) {
        onResolve({ filter: /.*/ }, ({ path }) => path in stubs ? { path, namespace: 'fixture' } : undefined);
        onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path] }));
      },
    }],
  });
  const bundle = { exports: {} };
  const current = new Proxy({}, { get: (_target, key) => data[key] });
  new Function('require', 'module', 'exports', 'data', outputFiles[0].text)(createRequire(import.meta.url), bundle, bundle.exports, current);
  return async (props) => renderToStaticMarkup(createElement('div', null, await bundle.exports.default(props)));
}

const activity = (id, stravaPostActivityId) => ({
  id, sessionId: id, title: `Ride ${id}`, day: '2026-11-09', durationSec: 600, distanceMeters: null, tss: 10, notes: null,
  stravaPostActivityId, trace: null, needsTrace: false, recordedZone: null, rideBands: [], segments: [],
});
const count = (html, text) => html.split(text).length - 1;

test('My activities mentions missing Strava uploads only to a connected rider', async () => {
  const render = await loadPage('app/(app)/athlete/activity/page.tsx');
  for (const view of ['cards', 'list']) {
    for (const connected of [false, true]) {
      data = {
        view, connected,
        feed: { activities: [activity(1, null), activity(2, '123')], missingTraceIds: [], count: 2, page: 1, totalPages: 1, totals: { durationSec: 1200, tss: 20, unknownLoad: 0 }, ftpWatts: null },
      };
      const html = await render({ searchParams: Promise.resolve({}) });
      assert.equal(html.includes('Not uploaded to Strava'), connected, `${view}, connected: ${connected}`);
      assert.equal(count(html, 'href="https://www.strava.com/activities/123"'), view === 'list' ? 2 : 1, 'an uploaded ride keeps its link');
    }
  }
});

test('a recorded ride mentions a missing Strava upload only to a connected rider', async () => {
  const render = await loadPage('app/(app)/athlete/session/[sessionId]/page.tsx');
  const session = { id: 1, title: 'Ride', workoutTitle: 'Ride', status: 'completed', durationSec: 600, activityDurationSec: 600, tss: 10, recordedRideId: 7, missingTraceId: null, date: new Date('2026-11-09T00:00:00Z'), blocks: [] };
  const page = () => render({ params: Promise.resolve({ sessionId: '1' }), searchParams: Promise.resolve({}) });
  for (const connected of [false, true]) {
    data = { connected, detail: { session }, stravaPost: { posted: null, availability: 'ready', activityId: 7, hasSamples: false } };
    assert.equal((await page()).includes('Not uploaded to Strava'), connected, `connected: ${connected}`);
  }
});
