import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { createActivityImportService } from '../lib/activity-import-service.ts';
import { createRideDraftService } from '../lib/ride-draft-service.ts';
import { decodeRows, parseRideDraftWrite } from '../lib/ride/ride-draft.ts';
import { disposableDatabaseSkip, withDisposableDatabase } from './disposable-postgres.ts';
import { formatDuration } from '../lib/format-duration.ts';
import { openRouteStep } from '../scripts/ride-setup.mjs';
import { installRideBluetooth } from './fixtures/ride-bluetooth.mjs';
import { openFixture, origin } from './fixtures/open-fixture.mjs';

/**
 * End to end in Chromium against PostgreSQL: the real ride page records from a simulated trainer, keeps the ride
 * online through the real ride-draft service, and recovers it after a crash on a device with no copy of its own.
 * The API routes are served by the same services the route handlers call, signed in as one athlete.
 */
function serveRideApi(context, { drafts, imports, userId, log }) {
  return context.route(/\/api\/(athlete\/ride-drafts|activity-imports)/, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    log.push(`${method} ${url.pathname}`);
    // The fixture's ride pages belong to account 1, which the disposable database's rider stands in for.
    if (request.headers()['x-ride-athlete'] !== '1') return json({ reason: 'account' }, 403);
    if (url.pathname === '/api/activity-imports') {
      const result = await imports.importForUser(userId, JSON.parse(request.postData()), { timeZone: 'Europe/Oslo' });
      return result.ok ? json(result, 201) : json({ error: result.error }, result.status);
    }
    if (url.pathname === '/api/athlete/ride-drafts') {
      const raw = url.searchParams.get('origin');
      return json({ drafts: await drafts.list(userId, raw === null ? {} : { origin: raw === 'free' ? null : Number(raw) }) });
    }
    const [, startedAt, action] = /^\/api\/athlete\/ride-drafts\/(\d+)(\/save)?$/.exec(url.pathname) ?? [];
    const startedAtMs = Number(startedAt);
    if (action) {
      const result = await drafts.save(userId, startedAtMs, { timeZone: 'Europe/Oslo', workoutOpen: async () => false });
      return result.ok ? json(result, 201) : json({ error: result.error }, result.status);
    }
    if (method === 'GET') {
      const loaded = await drafts.load(userId, startedAtMs);
      return loaded ? json(loaded) : json({ error: 'gone' }, 404);
    }
    if (method === 'DELETE') {
      await drafts.remove(userId, startedAtMs);
      return route.fulfill({ status: 204 });
    }
    const parsed = parseRideDraftWrite(JSON.parse(request.postData()), startedAtMs);
    if (!parsed.ok || !decodeRows(parsed.value.rows, parsed.value.fromSec)) return json({ error: 'invalid' }, 400);
    const result = await drafts.append(userId, startedAtMs, parsed.value);
    if (result.ok) return json(result.ack);
    return json(result.status === 409 ? { ...result.ack, reason: result.reason } : { reason: result.reason }, result.status);
  });
}

async function prepareDevice(context) {
  await context.addInitScript(installRideBluetooth);
  // Playwright's clock drives page timers only, so the ride uses its page-timer fallback.
  await context.addInitScript(() => { window.Worker = undefined; });
}

async function hide(page) {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

async function crash(context, page) {
  const cdp = await context.newCDPSession(page);
  const crashed = page.waitForEvent('crash');
  void cdp.send('Page.crash').catch(() => {});
  await crashed;
  await page.close();
}

test('a ride kept online survives a crash and a lost device, continues on another one and saves', { skip: disposableDatabaseSkip }, async () => {
  await withDisposableDatabase(async (db) => {
    const user = await db.user.create({ data: { email: `rider-${randomUUID()}@example.test`, name: 'Rider' } });
    const imports = createActivityImportService({ db });
    const drafts = createRideDraftService({ db, importRide: (userId, input, options) => imports.importForUser(userId, input, options) });
    const log = [];
    const api = { drafts, imports, userId: user.id, log };
    const onlineSec = async () => (await drafts.list(user.id))[0]?.timerSec ?? 0;
    const openDrafts = () => db.rideDraft.count({ where: { status: { in: ['running', 'paused', 'finished'] } } });
    const { context: laptop, errors, close, newContext } = await openFixture({ width: 1440, height: 900 });
    try {
      await prepareDevice(laptop);
      await serveRideApi(laptop, api);
      let page = await laptop.newPage();
      // Installed first so the trainer's notifications run on the same clock as the ride.
      await page.clock.install();
      await page.goto(`${origin}/?free&server`);
      const setup = page.getByRole('region', { name: 'Connect your devices' });
      await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await setup.getByText(/Tacx Flux/).first().waitFor();
      await page.clock.pauseAt(new Date(Date.now() + 60_000));
      await openRouteStep(page, 'Data');
      await page.getByRole('button', { name: 'Start free ride', exact: true }).click();
      await page.getByRole('button', { name: 'Pause', exact: true }).waitFor();

      // Two minutes on the trainer: the server follows about once a minute.
      for (let minute = 1; minute <= 2; minute += 1) {
        await page.clock.runFor(60_000);
        await expect.poll(onlineSec).toBeGreaterThanOrEqual((minute - 1) * 60);
      }
      const periodicWrites = log.filter((entry) => entry.startsWith('PUT')).length;
      assert.ok(periodicWrites <= 6, `${periodicWrites} writes in two minutes`);

      // Half a minute more, then the tab is hidden (lid closing, app switch): the last seconds go out at once.
      await page.clock.runFor(30_000);
      const beforeHide = await onlineSec();
      assert.ok(beforeHide < 150, 'the regular write has not happened yet');
      await hide(page);
      await expect.poll(onlineSec).toBe(150);

      // The laptop dies. Its storage is gone with it: the rider picks up a tablet.
      await crash(laptop, page);
      const tablet = await newContext({ viewport: { width: 1440, height: 900 } });
      await prepareDevice(tablet);
      await serveRideApi(tablet, api);
      const list = await tablet.newPage();
      await list.goto(`${origin}/?notice&server`);
      await list.getByText(`${formatDuration(150)} recorded, kept online`, { exact: false }).waitFor();
      await list.close();

      page = await tablet.newPage();
      await page.clock.install();
      await page.goto(`${origin}/?free&server`);
      await page.getByRole('heading', { name: 'Unfinished ride found' }).waitFor();
      await page.getByText(/kept online$/).waitFor();
      await page.getByText('2:30', { exact: true }).waitFor();
      await expect(page.getByText('Avg power').locator('..')).toContainText('210');
      await page.getByRole('button', { name: 'Restore paused ride' }).click();
      await page.getByRole('button', { name: 'Resume', exact: true }).click();
      await page.clock.runFor(65_000);
      // The next regular write leaves an interval after the one Resume sent. The sync timer and the ride's 250 ms
      // ticker run apart, so it may leave just before the 60th new second is recorded; that one goes with the next.
      await expect.poll(onlineSec).toBeGreaterThanOrEqual(150 + 59);

      await page.getByRole('button', { name: 'Finish', exact: true }).click();
      await page.getByRole('button', { name: 'Finish and save' }).click();
      await page.getByText('Saved as “Free ride” in My activities.').waitFor();
      const activity = await db.activity.findFirstOrThrow({ where: { athleteId: user.id } });
      assert.ok(activity.durationSec >= 215, `${activity.durationSec} s saved`);
      assert.equal(await openDrafts(), 0, 'saving closed the online copy');

      // The laptop comes back with its own shorter copy of the ride: saving it finds the saved ride.
      await page.close();
      page = await laptop.newPage();
      await page.goto(`${origin}/?free&server`);
      await page.getByText(/saved only on this device$/).waitFor();
      await page.getByRole('button', { name: 'Save what I have' }).click();
      await page.getByText('This ride was already saved.').waitFor();
      assert.equal(await db.activity.count(), 1);

      // A second ride on the tablet is lost mid-ride and saved from the laptop's list without its device.
      await page.close();
      const second = await tablet.newPage();
      await second.clock.install();
      await second.goto(`${origin}/?free&server`);
      await openRouteStep(second, 'Data');
      await second.getByRole('button', { name: /^Start (free ride|without devices)$/ }).first().click();
      // A hard crash with no page hide: the server is at most one interval behind.
      await second.clock.runFor(91_000);
      await expect.poll(onlineSec).toBeGreaterThanOrEqual(60);
      await crash(tablet, second);
      page = await laptop.newPage();
      await page.goto(`${origin}/?notice&server`);
      let entry = page.getByRole('listitem').filter({ hasText: 'kept online' });
      // Continue opens exactly this ride, even where this device keeps another (saved) one.
      const href = await entry.getByRole('link', { name: 'Continue' }).getAttribute('href');
      const [, resume] = /^\/athlete\/ride\/free\?resume=(\d+)$/.exec(href ?? '') ?? [];
      assert.ok(resume, href);
      await page.goto(`${origin}/?free&server&resume=${resume}`);
      await page.getByRole('heading', { name: 'Unfinished ride found' }).waitFor();
      await page.getByText(/kept online$/).waitFor();
      await page.goto(`${origin}/?notice&server`);
      entry = page.getByRole('listitem').filter({ hasText: 'kept online' });
      await entry.getByRole('button', { name: 'Save what I have' }).click();
      await page.getByText('saved.', { exact: false }).waitFor();
      assert.equal(await db.activity.count(), 2);
      assert.equal(await openDrafts(), 0);
      assert.deepEqual(errors, []);
    } finally {
      await close();
    }
  });
});
