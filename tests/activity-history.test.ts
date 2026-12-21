import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { toDayKey } from '../lib/day-key.ts';
import { createAthleteService } from '../lib/athlete-service.ts';
import { createActivitySearch, getActivityHref, parseActivityFilters } from '../lib/activity-navigation.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';

test('activity navigation validates query values and preserves filters between pages', () => {
  assert.deepEqual(parseActivityFilters({ page: ['2'], q: ['run'] }), { page: 1, query: '', sort: 'newest' });
  for (const page of ['-1', '0', '1.5', 'Infinity', '99999999999999']) {
    assert.equal(parseActivityFilters({ page }).page, 1);
  }
  for (const sort of ['unknown', ['tss'], 'newest']) {
    assert.equal(getActivityHref(parseActivityFilters({ sort })), '/athlete/activity');
  }
  const filters = parseActivityFilters({ sort: 'duration', page: '2', q: '  hills & tempo  ' });
  const url = new URL(getActivityHref(filters, 3), 'http://localhost');
  assert.equal(url.searchParams.get('q'), 'hills & tempo');
  assert.equal(url.searchParams.get('sort'), 'duration');
  assert.equal(url.searchParams.get('page'), '3');
  assert.equal(getActivityHref(parseActivityFilters({})), '/athlete/activity');
});

function startSearch(t: TestContext, params: Parameters<typeof parseActivityFilters>[0]) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const field = { draft: parseActivityFilters(params).query, sent: [] as string[] };
  const search = createActivitySearch(parseActivityFilters(params), (href) => field.sent.push(href), (draft) => { field.draft = draft; });
  const visit = (href: string) => search.leave(new URL(href, 'http://localhost'));
  return { search, field, visit, wait: (ms = 300) => t.mock.timers.tick(ms) };
}

test('sorting applies a pending draft once, resets the page and survives later searches', (t) => {
  const { search, field, wait } = startSearch(t, { page: '2' });
  search.type(' hills ');
  search.sort('tss', field.draft);
  wait();
  assert.deepEqual(field.sent, ['/athlete/activity?q=hills&sort=tss']);
  search.type('tempo');
  wait();
  assert.equal(field.sent.at(-1), '/athlete/activity?q=tempo&sort=tss');
});

test('a search is sent once typing settles for 300 ms', (t) => {
  const { search, field, wait } = startSearch(t, { page: '2' });
  search.type('hil');
  wait(299);
  search.type('  hills ');
  wait(299);
  assert.deepEqual(field.sent, []);
  wait(1);
  assert.deepEqual(field.sent, ['/athlete/activity?q=hills']);
  assert.equal(field.draft, '  hills ');
  // Its own URL arriving leaves the field and whatever is typed next alone.
  search.type('  hills a');
  search.sync(parseActivityFilters({ q: 'hills' }));
  assert.equal(field.draft, '  hills a');
  wait();
  assert.equal(field.sent.at(-1), '/athlete/activity?q=hills+a');
});

test('Clear cancels a waiting search before the cleared URL has arrived', (t) => {
  const { search, field, visit, wait } = startSearch(t, { q: 'zz' });
  search.type('zzz');
  visit('/athlete/activity');
  wait(1000);
  assert.deepEqual(field.sent, []);
  assert.equal(field.draft, '');
  // Typing after Clear builds on the cleared filters, and the late arrival does not erase it.
  search.type('hills');
  search.sync(parseActivityFilters({}));
  assert.equal(field.draft, 'hills');
  wait();
  assert.deepEqual(field.sent, ['/athlete/activity?q=hills']);
});

test('Back cancels a waiting search, also when only the page differs', (t) => {
  const { search, field, visit, wait } = startSearch(t, { q: 'zz', page: '2' });
  search.type('zzz');
  visit('/athlete/activity?q=zz');
  wait(1000);
  assert.deepEqual(field.sent, []);
  assert.equal(field.draft, 'zz');
});

test('leaving Activity, or a URL the bar did not ask for, cancels a waiting search', (t) => {
  const { search, field, visit, wait } = startSearch(t, {});
  search.type('hills');
  visit('/athlete/workouts');
  wait();
  assert.deepEqual(field.sent, []);

  search.type('tempo');
  search.sync(parseActivityFilters({ q: 'long' }));
  wait();
  assert.deepEqual(field.sent, []);
  assert.equal(field.draft, 'long');

  // A refresh of the same URL is not a navigation.
  search.type('longer');
  search.sync(parseActivityFilters({ q: 'long' }));
  wait();
  assert.equal(field.sent.at(-1), '/athlete/activity?q=longer');
});

test('activity history pages and filtered totals retain outcomes and athlete isolation in PostgreSQL', { skip: disposableDatabaseSkip }, async (t) => {
  await withDisposableDatabase(async (db) => {
    const athlete = await db.user.create({ data: { email: 'history@example.test' } });
    const other = await db.user.create({ data: { email: 'foreign@example.test' } });
    const missingAccount = { id: 2_147_483_000 };
    for (let index = 0; index < 27; index++) {
      const endurance = index % 2 === 0;
      const owner = index === 26 ? other.id : athlete.id;
      await db.session.create({ data: {
        athleteId: owner,
        date: new Date('2026-11-09T00:00:00Z'),
        title: `${endurance ? 'Endurance' : 'Ride'} ${index}`,
        source: 'athlete-started',
        status: 'completed',
        activity: { create: {
          athleteId: owner,
          recordedWith: index === 24 ? 'live' : 'ride',
          metricsSource: index === 24 ? 'manual-actual' : 'file-import',
          rideExecutionJson: index === 0 ? JSON.stringify({ segments: [{ kind: 'free', startSec: 0, endSec: 600 }] }) : null,
          stravaPostActivityId: index === 25 ? '123456789' : null,
          completedAt: new Date('2026-11-09T10:00:00Z'),
          durationSec: endurance ? 600 : 1200,
          tss: endurance ? 10 : 20,
          zoneDistributionJson: '{}',
          segmentsJson: '[]',
          notes: `Saved outcome ${index}`,
        } },
      } });
    }
    const service = createAthleteService({ db });

    await t.test('every recorded ride is reachable with stable ordering even for tied timestamps', async () => {
      const first = await service.loadActivityFeed(athlete.id);
      const second = await service.loadActivityFeed(athlete.id, parseActivityFilters({ page: '2' }));
      const third = await service.loadActivityFeed(athlete.id, parseActivityFilters({ page: '3' }));
      assert.ok(first && second && third);
      assert.equal(first.count, 26);
      assert.deepEqual(first.totals, { durationSec: 23400, tss: 390, unknownLoad: 0 });
      assert.deepEqual(second.totals, first.totals);
      assert.equal(first.activities.length, 12);
      assert.equal(second.activities.length, 12);
      assert.equal(third.activities.length, 2);
      const all = [...first.activities, ...second.activities, ...third.activities];
      assert.equal(new Set(all.map((item) => item.id)).size, 26);
      assert.equal(all[0].title, 'Ride 25');
      assert.equal(all[0].stravaPostActivityId, '123456789');
      assert.equal(all[1].title, 'Endurance 24');
      assert.equal(all[1].stravaPostActivityId, null);
      assert.equal(all[25].title, 'Endurance 0');
      assert.equal(all[25].notes, 'Saved outcome 0');
    });

    await t.test('the name filter applies to all totals and pages', async () => {
      const feed = await service.loadActivityFeed(athlete.id, parseActivityFilters({ q: 'endurance', page: '2' }));
      assert.ok(feed);
      assert.equal(feed.count, 13);
      assert.deepEqual(feed.totals, { durationSec: 7800, tss: 130, unknownLoad: 0 });
      assert.equal(feed.activities.length, 1);
      assert.equal(feed.activities[0].title, 'Endurance 0');
      assert.equal(feed.page, 2);
    });

    await t.test('empty results and stale pages stay valid without revealing other athletes', async () => {
      const empty = await service.loadActivityFeed(athlete.id, parseActivityFilters({ q: 'Endurance 26' }));
      assert.ok(empty);
      assert.equal(empty.count, 0);
      assert.deepEqual(empty.totals, { durationSec: 0, tss: 0, unknownLoad: 0 });
      const stale = await service.loadActivityFeed(athlete.id, parseActivityFilters({ page: '999999999' }));
      assert.ok(stale);
      assert.equal(stale.page, 3);
      assert.equal(stale.activities.length, 2);
      assert.equal(await service.loadActivityFeed(missingAccount.id), null);
      assert.equal(await service.loadActivityFeed(9999), null);
    });

    await t.test('sorts precede pagination and put missing metrics last', async () => {
      const titles = async (sort: string, page = '1', q = '') => {
        const feed = await service.loadActivityFeed(athlete.id, parseActivityFilters({ sort, page, q }));
        assert.ok(feed);
        return feed.activities.map((activity) => activity.title);
      };
      assert.deepEqual(await titles('oldest', '2', 'endurance'), ['Endurance 24']);
      assert.deepEqual((await titles('duration', '2')).slice(0, 2), ['Ride 1', 'Endurance 24']);
      await db.activity.updateMany({ where: { athleteId: athlete.id, notes: 'Saved outcome 25' }, data: { tss: null } });
      await db.activity.updateMany({ where: { athleteId: athlete.id, notes: 'Saved outcome 2' }, data: { distanceMeters: 1000, tss: 75 } });
      assert.deepEqual((await titles('tss')).slice(0, 2), ['Endurance 2', 'Ride 23']);
      assert.deepEqual(await titles('tss', '3'), ['Endurance 0', 'Ride 25']);
      assert.deepEqual((await titles('distance')).slice(0, 2), ['Endurance 2', 'Ride 25']);
    });

    await t.test('workout name searches treat percent, underscore, and backslash literally', async () => {
      await db.session.updateMany({ where: { athleteId: athlete.id, title: 'Endurance 0' }, data: { title: '90% FTP_under\\hill' } });
      for (const query of ['%', '_', '90% ftp_', '\\hill']) {
        const feed = await service.loadActivityFeed(athlete.id, parseActivityFilters({ q: query }));
        assert.ok(feed);
        assert.equal(feed.count, 1);
        assert.equal(feed.activities[0].title, '90% FTP_under\\hill');
        assert.deepEqual(feed.totals, { durationSec: 600, tss: 10, unknownLoad: 0 });
      }
    });

    await t.test('search finds a recorded ride by its saved title and primary workout', async () => {
      const [matched] = await db.activity.findMany({ where: { athleteId: athlete.id, session: { title: 'Ride 1' } } });
      await db.activity.update({ where: { id: matched.id }, data: { importTitle: 'Morning Zwift laps' } });
      const byImportName = await service.loadActivityFeed(athlete.id, parseActivityFilters({ q: 'zwift' }));
      assert.deepEqual(byImportName?.activities.map((item) => item.id), [matched.id]);
      const byPlanName = await service.loadActivityFeed(athlete.id, parseActivityFilters({ q: 'Ride 1' }));
      assert.ok(byPlanName?.activities.some((item) => item.id === matched.id));
      await db.activity.update({ where: { id: matched.id }, data: { importTitle: null } });
    });

    await t.test('home, history and review share the local start day across midnight and a month boundary', async () => {
      const ride = await db.activity.findFirstOrThrow({ where: { athleteId: athlete.id, session: { title: 'Ride 25' } } });
      await db.activity.update({ where: { id: ride.id }, data: {
        startedAt: new Date('2026-12-01T07:55:00Z'), completedAt: new Date('2026-12-01T08:15:00Z'),
      } });
      for (const [timeZone, expected] of [['America/Los_Angeles', '2026-11-30'], ['Europe/Oslo', '2026-12-01']]) {
        const home = await service.loadHomeDashboard(athlete.id, { timeZone });
        const history = await service.loadActivityFeed(athlete.id, undefined, timeZone);
        const detail = await service.loadSessionDetail(athlete.id, ride.sessionId, { timeZone });
        assert.equal(home?.recentActivities[0].day, expected);
        assert.equal(history?.activities[0].day, expected);
        assert.ok(detail?.session.rideDate);
        assert.equal(toDayKey(detail.session.rideDate), expected);
      }
      await db.activity.update({ where: { id: ride.id }, data: { startedAt: null } });
      const history = await service.loadActivityFeed(athlete.id, undefined, 'America/Los_Angeles');
      assert.equal(history?.activities[0].day, '2026-12-01');
    });
  });
});
