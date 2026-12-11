import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import { installRideBluetooth } from './fixtures/ride-bluetooth.mjs';

// The workout builder's dynamic import, made to fail as often as a test asks, like a chunk that did
// not download. Every attempt is counted in `window.builderImports`.
const flakyBuilderModule = `
  const builder = require('./components/WorkoutBuilder.tsx');
  Object.defineProperty(module.exports, 'WorkoutBuilder', { enumerable: true, get() {
    window.builderImports = (window.builderImports ?? 0) + 1;
    if (window.builderImports <= (window.failBuilderImports ?? 0)) throw new Error('Workout builder did not load');
    return builder.WorkoutBuilder;
  } });
`;

const origin = 'http://localhost';

/** Bundles the real components in tests/fixtures/ui-sdk.tsx and serves them to a fresh browser context. */
async function openFixture(viewport) {
  const directory = await mkdtemp(join(tmpdir(), 'tempobuilder-ui-'));
  let browser;
  const close = async () => {
    await browser?.close();
    await rm(directory, { recursive: true, force: true });
  };
  try {
    await build({ entryPoints: ['tests/fixtures/ui-sdk.tsx'], bundle: true, outfile: join(directory, 'fixture.js'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, plugins: [{ name: 'fixture', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'router', namespace: 'fixture' }));
      builder.onLoad({ filter: /^router$/, namespace: 'fixture' }, () => ({ contents: 'export const useRouter = () => ({ refresh() {}, replace(href) { (window.replaced ??= []).push(href); } });' }));
      builder.onResolve({ filter: /^@\/components\/WorkoutBuilder$/ }, ({ kind }) => (kind === 'dynamic-import' ? { path: 'flaky-builder', namespace: 'fixture' } : undefined));
      builder.onLoad({ filter: /^flaky-builder$/, namespace: 'fixture' }, () => ({ contents: flakyBuilderModule, resolveDir: process.cwd() }));
    } }] });
    const fixture = await readFile(join(directory, 'fixture.js'));
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport });
    await context.route(`${origin}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/fixture.js') await route.fulfill({ body: fixture, contentType: 'text/javascript' });
      else await route.fulfill({ body: '<div id="root"></div><script src="/fixture.js"></script>', contentType: 'text/html' });
    });
    context.setDefaultTimeout(7500);
    const errors = [];
    context.on('page', (opened) => opened.on('pageerror', (error) => errors.push(error.message)));
    return { context, errors, close };
  } catch (error) {
    await close();
    throw error;
  }
}

test('onboarding previews advance in whole seconds and settle after a short sample', async () => {
  const { context, errors, close } = await openFixture({ width: 390, height: 844 });
  try {
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?onboarding`);
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    const next = page.getByRole('button', { name: 'Continue', exact: true });
    await next.click();
    await next.click();
    await page.getByRole('button', { name: /Friday 11 December, today/ }).click();
    await next.click();

    await page.getByRole('button', { name: /Smart trainer/ }).click();
    const countdown = page.getByText(/left in block/);
    const power = page.getByText('Target power', { exact: true }).locator('..');
    await expect(countdown).toContainText('0:02');
    await expect(power).toContainText('100 W');
    await page.clock.runFor(500);
    await expect(countdown).toContainText('0:02');
    await page.clock.runFor(500);
    await expect(countdown).toContainText('0:01');
    await expect(power).toContainText('100 W');

    const setHidden = (hidden) => page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await setHidden(true);
    await page.clock.fastForward('30:00');
    await expect(countdown).toContainText('0:01');
    await setHidden(false);
    await page.clock.runFor(1000);
    await expect(countdown).toContainText('10:00');
    await expect(power).toContainText('150 W');
    await page.clock.runFor(2000);
    await expect(countdown).toContainText('9:58');
    await page.clock.fastForward('30:00');
    await expect(countdown).toContainText('9:58');
    await expect(power).toContainText('150 W');

    await page.getByRole('button', { name: /Block timer/ }).click();
    await expect(page.getByText('0:02', { exact: true })).toBeVisible();
    await page.clock.runFor(1000);
    await expect(page.getByText('0:01', { exact: true })).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.runFor(5000);
    await expect(page.getByText('0:01', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Smart trainer/ }).click();
    await page.clock.fastForward('30:00');
    await expect(countdown).toContainText('0:02');
    await expect(power).toContainText('100 W');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a ride screen that remounts in the same tab keeps its own lock instead of reporting another tab', async () => {
  const { context, errors, close } = await openFixture();
  try {
    const page = await context.newPage();
    await page.goto(`${origin}/?free&remount`);
    const start = page.getByRole('button', { name: 'Start without devices' });
    await start.waitFor();
    for (let round = 0; round < 3; round += 1) {
      await page.getByRole('button', { name: 'Remount ride' }).click();
      await start.waitFor();
      assert.equal(await page.getByText('This ride is open in another tab.', { exact: false }).count(), 0);
    }
    // A real second tab is still turned away.
    const secondTab = await context.newPage();
    await secondTab.goto(`${origin}/?free`);
    await secondTab.getByText('This ride is open in another tab.', { exact: false }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('an Activity search still waiting on its debounce yields to Clear and Back', async (t) => {
  const { context, close } = await openFixture();
  try {
    const open = async () => {
      const page = await context.newPage();
      await page.clock.install();
      await page.goto(`${origin}/athlete/activity?q=zz&sport=RUNNING&source=imported`);
      await page.clock.pauseAt(new Date(Date.now() + 2000));
      return { page, search: page.getByRole('searchbox', { name: 'Search activities' }) };
    };
    const replaced = (page) => page.evaluate(() => window.replaced ?? []);

    await t.test('Clear empties the field and nothing searches for the old text', async () => {
      const { page, search } = await open();
      await search.fill('zzz');
      await page.getByRole('link', { name: 'Clear search and sport' }).click();
      await page.clock.runFor(1000);
      assert.deepEqual(await replaced(page), []);
      assert.equal(await search.inputValue(), '');
      await search.fill('hills');
      await page.clock.runFor(300);
      assert.deepEqual(await replaced(page), ['/athlete/activity?q=hills&source=imported']);
    });

    await t.test('Back restores its entry without the waiting search', async () => {
      const { page, search } = await open();
      // Page 2 sits behind the page on screen, so Back leaves the address its filters came from.
      await page.evaluate(() => {
        const shown = location.href;
        history.replaceState(null, '', `${shown}&page=2`);
        history.pushState(null, '', shown);
      });
      await search.fill('zzz');
      await page.goBack();
      await page.clock.runFor(1000);
      assert.deepEqual(await replaced(page), []);
      assert.equal(await search.inputValue(), 'zz');
    });
  } finally {
    await close();
  }
});

// Isolated real components: router navigation is outside this interaction test.
for (const width of [390, 1440]) test(`TempoBuilder controls preserve keyboard, focus, and workout actions at ${width}px`, async () => {
  const { context, errors, close } = await openFixture({ width, height: 900 });
  try {
    let page = await context.newPage();
    await page.goto(origin);
    const setting = page.getByRole('switch', { name: 'Weekly summary' });
    await setting.focus();
    await page.keyboard.press('Space');
    assert.equal(await setting.getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByRole('switch', { name: 'Disabled setting' }).isDisabled(), true);
    await page.getByRole('button', { name: 'Compare plan and result' }).click();
    const actual = page.getByRole('radio', { name: 'Result', exact: true });
    await actual.waitFor();
    await actual.focus();
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.getByRole('radio', { name: 'Plan', exact: true }).getAttribute('aria-checked'), 'true');
    await page.getByRole('button', { name: 'Close comparison' }).click();
    const trigger = page.getByRole('button', { name: 'Remove workout', exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog');
    await dialog.waitFor();
    assert.equal(await page.getByRole('button', { name: 'Keep workout' }).evaluate(el => el === document.activeElement), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
    await page.evaluate(() => {
      window.fetch = () => new Promise(resolve => { window.finishDelete = () => resolve(new Response(JSON.stringify({ error: 'Try again' }), { status: 409 })); });
    });
    await trigger.click();
    await dialog.getByRole('button', { name: 'Remove workout', exact: true }).click();
    await page.keyboard.press('Escape');
    assert.equal(await dialog.isVisible(), true);
    await page.evaluate(() => window.finishDelete());
    await page.getByRole('alert').waitFor();
    assert.equal(await page.getByRole('alert').textContent(), 'Try again');
    assert.equal(await dialog.isVisible(), true);
    await page.evaluate(() => { window.fetch = async () => new Response('{}'); });
    await dialog.getByRole('button', { name: 'Remove workout', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('output').textContent(), 'Morning run');

    await page.addInitScript(installRideBluetooth, { cancelTrainerOnce: true });
    const rideUrl = `${origin}/?${width < 640 ? 'ride' : 'free'}`;
    const rideKey = `tempo-ride-v2-1-${width < 640 ? '1' : 'free'}`;
    await page.goto(`${rideUrl}&denyBluetooth`);
    const setup = page.getByRole('region', { name: 'Connect your devices' });
    const connectTrainer = setup.getByRole('button', { name: 'Connect trainer / power', exact: true });
    await connectTrainer.focus();
    await page.keyboard.press('Enter');
    const showAll = setup.getByRole('button', { name: 'Show all devices for trainer / power' });
    if (process.env.UI_SCREENSHOT_DIR) {
      await showAll.waitFor();
      await setup.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `connections-show-all-${width}.png`) });
    }
    await showAll.click();
    await setup.getByText('Pairing denied').waitFor();
    assert.equal(await setup.getByRole('button', { name: 'Connect heart rate' }).isVisible(), true);
    assert.equal(await setup.getByRole('button', { name: 'Connect cadence' }).isVisible(), true);
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 2000));
    await setup.getByRole('button', { name: 'Start without devices' }).click();
    const pause = page.getByRole('button', { name: 'Pause', exact: true });
    await pause.waitFor();

    const devices = page.getByRole('button', { name: 'Connect devices', exact: true }).first();
    const devicesDialog = page.getByRole('dialog', { name: 'Devices' });
    await devices.focus();
    await page.keyboard.press('Enter');
    await devicesDialog.getByRole('button', { name: 'Connect heart rate' }).click();
    await devicesDialog.getByText('HRM-Pro').waitFor();
    await page.keyboard.press('Escape');
    await devicesDialog.waitFor({ state: 'hidden' });
    const connectedDevices = page.getByRole('button', { name: 'Devices: Heart rate: HRM-Pro', exact: true }).first();
    assert.equal(await connectedDevices.evaluate(el => el === document.activeElement), true);
    const readCheckpointJson = (tab) => tab.evaluate(async (key) => {
      const databases = await indexedDB.databases();
      if (!databases.some(({ name }) => name === 'tempo-ride-checkpoints')) return null;
      const request = indexedDB.open('tempo-ride-checkpoints', 1);
      const db = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      try {
        if (!db.objectStoreNames.contains('recordings')) return null;
        const read = db.transaction('recordings').objectStore('recordings').get(key);
        return await new Promise((resolve, reject) => {
          read.onsuccess = () => resolve(read.result ?? null);
          read.onerror = () => reject(read.error);
        });
      } finally {
        db.close();
      }
    }, rideKey);
    const readCheckpoint = (tab, seconds) => expect.poll(async () => {
      return JSON.parse((await readCheckpointJson(tab)) ?? 'null')?.recording.timerSec ?? null;
    }).toBe(seconds);
    const secondTab = await context.newPage();
    await secondTab.goto(rideUrl);
    await secondTab.getByText('This ride is open in another tab.', { exact: false }).waitFor();
    await secondTab.close();

    // Simulate a minute of offline riding, then kill the renderer without pagehide.
    await context.setOffline(true);
    await page.clock.fastForward(1000);
    await readCheckpoint(page, 1);
    if (width >= 640) {
      await page.getByRole('button', { name: 'Start workout', exact: true }).click();
      const picker = page.getByRole('dialog', { name: 'Start a workout' });
      await picker.getByRole('button', { name: 'Start', exact: true }).click();
      await picker.waitFor({ state: 'hidden' });
    }
    await page.clock.fastForward(60_000);
    await readCheckpoint(page, 61);
    await page.clock.fastForward(10_000);
    await readCheckpoint(page, 61);
    // The CDP crash closes the target and rejects its pending command.
    const cdp = await context.newCDPSession(page);
    const crashed = page.waitForEvent('crash');
    void cdp.send('Page.crash').catch(() => {});
    await crashed;
    await page.close();
    await context.setOffline(false);

    page = await context.newPage();
    await page.goto(width < 640 ? rideUrl : `${rideUrl}&edited-workout`);
    await page.getByRole('heading', { name: 'Unfinished ride found' }).waitFor();
    await page.getByText('1:01', { exact: true }).waitFor();
    const discard = page.getByRole('button', { name: 'Discard…', exact: true });
    await discard.click();
    const discardDialog = page.getByRole('alertdialog', { name: 'Discard this unsaved ride?' });
    await discardDialog.waitFor();
    const keepRide = discardDialog.getByRole('button', { name: 'Keep ride' });
    assert.equal(await keepRide.evaluate((button) => button === document.activeElement), true);
    await keepRide.click();
    await discardDialog.waitFor({ state: 'hidden' });
    await readCheckpoint(page, 61);

    await page.evaluate(() => {
      window.fetch = async () => new Response(JSON.stringify({ error: 'Save rejected' }), { status: 409 });
    });
    if (width < 640) {
      await page.getByRole('button', { name: 'Restore paused ride' }).click();
      await page.getByRole('button', { name: 'Resume', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Finish ride', exact: true }).click();
      await page.getByRole('button', { name: 'Finish and save' }).click();
    } else {
      await page.getByText('The workout could not be restored.', { exact: false }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Restore paused ride' }).count(), 0);
      await page.getByRole('button', { name: 'Save what I have' }).click();
    }
    await page.getByRole('alert').filter({ hasText: 'Save rejected' }).waitFor();
    await readCheckpoint(page, 61);
    if (width >= 640) {
      const { recording } = JSON.parse(await readCheckpointJson(page));
      assert.deepEqual(recording.segments.map(({ kind, startSec, endSec }) => [kind, startSec, endSec]), [
        ['free', 0, 1], ['workout', 1, 61],
      ]);
    }
    await page.evaluate(() => {
      window.fetch = async (_url, options) => {
        const body = JSON.parse(options.body);
        if (body.plannedSessionId !== 1 || body.durationSec !== 61) return Response.json({ error: 'Wrong recovered ride' }, { status: 400 });
        return Response.json({ sessionId: 42 });
      };
    });
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.getByText('Saved and added to your Calendar.').waitFor();
    await expect(page.getByRole('link', { name: 'Open saved ride' })).toHaveAttribute('href', '/athlete/session/42');
    await readCheckpoint(page, null);

    await page.reload();
    await page.getByRole('button', { name: 'Start without devices' }).click();
    await page.clock.fastForward(1000);
    await readCheckpoint(page, 1);
    if (width < 640) await page.reload();
    else await page.goto(`${origin}/?notice`);
    await discard.click();
    await discardDialog.getByRole('button', { name: 'Discard ride', exact: true }).click();
    await discardDialog.waitFor({ state: 'hidden' });
    await readCheckpoint(page, null);
    await page.goto(rideUrl);
    await page.getByRole('button', { name: 'Start without devices' }).waitFor();

    if (width >= 640) {
      // A tab without Web Locks can export, but cannot adopt or delete a checkpoint.
      await page.getByRole('button', { name: 'Start without devices' }).click();
      await page.clock.fastForward(1000);
      await readCheckpoint(page, 1);
      await context.addInitScript(() => {
        const params = new URLSearchParams(location.search);
        if (params.has('no-lock')) Object.defineProperty(navigator, 'locks', { value: undefined });
        if (params.has('no-idb')) Object.defineProperty(window, 'indexedDB', {
          get() { throw new DOMException('IndexedDB permission denied', 'SecurityError'); },
        });
      });
      const readOnlyTab = await context.newPage();
      await readOnlyTab.goto(`${rideUrl}&no-lock`);
      await readOnlyTab.getByText('This browser can’t safely record or change rides across tabs.').waitFor();
      assert.equal(await readOnlyTab.getByRole('button', { name: 'Download backup' }).isVisible(), true);
      assert.equal(await readOnlyTab.getByRole('button', { name: 'Restore paused ride' }).count(), 0);
      assert.equal(await readOnlyTab.getByRole('button', { name: 'Discard…' }).count(), 0);
      await readOnlyTab.close();

      // Recover the localStorage copy while IndexedDB is unreadable and leave all copies intact.
      const json = await readCheckpointJson(page);
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [rideKey, json]);
      await page.goto(`${rideUrl}&no-idb`);
      await page.getByText('Some device storage is unavailable.', { exact: false }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Restore paused ride' }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Discard…' }).count(), 0);
      await page.evaluate(() => {
        window.fetch = async () => Response.json({ sessionId: 1 });
      });
      await page.getByRole('button', { name: 'Save what I have' }).click();
      await page.getByText('Saved and added to your Calendar.', { exact: false }).waitFor();
      assert.equal(await page.evaluate((key) => localStorage.getItem(key), rideKey), json);
      await page.reload();
      await page.getByRole('heading', { name: 'This ride was already saved' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Save what I have' }).count(), 0);

      await page.goto(rideUrl);
      await readCheckpoint(page, 1);
      await page.getByRole('button', { name: 'Remove device copy' }).click();
      await page.getByRole('button', { name: 'Start without devices' }).waitFor();
      await readCheckpoint(page, null);
    }

    await page.clock.resume();
    await page.addInitScript(installRideBluetooth, { cancelTrainerOnce: true });
    await page.goto(`${origin}/?ride`);
    {
      const setup = page.getByRole('region', { name: 'Connect your devices' });
      const showAll = setup.getByRole('button', { name: 'Show all devices for trainer / power' });
      const devicesDialog = page.getByRole('dialog', { name: 'Devices' });
      await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await showAll.focus();
      await page.keyboard.press('Enter');
      await setup.getByText(/Tacx Flux.*Power only/).waitFor();
      const disconnectTrainer = setup.getByRole('button', { name: 'Disconnect trainer / power' });
      assert.equal(await disconnectTrainer.evaluate(el => el === document.activeElement), true);
      await setup.getByRole('button', { name: 'Connect heart rate' }).click();
      await setup.getByText('HRM-Pro').waitFor();
      await page.getByRole('button', { name: 'Route', exact: true }).click();
      await setup.getByRole('button', { name: 'Start ride', exact: true }).click();
      await page.getByRole('group', { name: /Virtual course/ }).waitFor();
      const paired = page.getByRole('button', { name: 'Devices: Trainer / power: Tacx Flux, Heart rate: HRM-Pro' }).first();
      await paired.click();
      await devicesDialog.getByRole('button', { name: 'Disconnect heart rate' }).click();
      await devicesDialog.getByRole('button', { name: 'Close', exact: true }).click();
      await page.getByRole('button', { name: 'Devices: Trainer / power: Tacx Flux', exact: true }).first().waitFor();

      await page.goto(`${origin}/?ride&free`);
      await setup.getByRole('button', { name: 'Connect cadence' }).click();
      await setup.getByText('Garmin Cadence').waitFor();
      await page.getByRole('button', { name: 'Incline', exact: true }).click();
      await page.getByRole('button', { name: 'Increase Incline 0.5%' }).click();
      await setup.getByRole('button', { name: 'Start free ride', exact: true }).click();
      await page.getByRole('button', { name: 'Devices: Cadence: Garmin Cadence', exact: true }).first().waitFor();
      const mode = page.getByRole('group', { name: 'Trainer mode' });
      await expect(mode.getByRole('button', { name: 'Incline' })).toHaveAttribute('aria-pressed', 'true');
      // Without a trainer the mode and value stay changeable, and the screen says why nothing happens yet.
      await expect(mode.getByRole('button', { name: 'ERG', exact: true })).toBeEnabled();
      await expect(page.getByText('Connect a smart trainer to control resistance. Your choice is kept.').first()).toBeVisible();
      await expect(page.getByRole('group', { name: 'Incline', exact: true })).toContainText('0.5 %');
      await page.getByRole('button', { name: 'Increase Incline 0.5%' }).click();
      await expect(page.getByRole('group', { name: 'Incline', exact: true })).toContainText('1.0 %');
      await page.getByRole('button', { name: 'Decrease Incline 0.5%' }).click();
      await page.keyboard.press('e');
      await expect(mode.getByRole('button', { name: 'No ERG' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('group', { name: 'Incline', exact: true })).toHaveCount(0);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('tempo.ride.free'))), { mode: 'free', gradePct: 0.5, watts: 150 });
    }

    await page.goto(`${origin}/?live`);
    await page.getByRole('heading', { name: '50% FTP' }).waitFor();
    const workoutSteps = page.getByRole('list');
    assert.equal(await workoutSteps.isVisible(), false);
    await page.getByText('Workout blocks', { exact: true }).click();
    assert.equal(await workoutSteps.locator('[aria-current="step"]').count(), 1);
    await page.getByText('Workout blocks', { exact: true }).click();
    const controls = page.getByRole('navigation', { name: 'Workout controls' });
    await controls.getByRole('button', { name: 'Start', exact: true }).click();
    await controls.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.reload();
    await controls.getByRole('button', { name: 'Resume', exact: true }).waitFor();
    const next = controls.getByRole('button', { name: 'Next block', exact: true });
    await next.click();
    await page.getByText('No set time', { exact: true }).first().waitFor();
    await controls.getByRole('button', { name: 'Previous block' }).click();
    await controls.getByRole('button', { name: 'Start', exact: true }).click();
    await page.getByRole('button', { name: 'More workout options' }).focus();
    await page.keyboard.press('Enter');
    const restart = page.getByRole('menuitem', { name: 'Restart workout' });
    await restart.waitFor();
    await restart.press('Enter');
    await controls.getByRole('button', { name: 'Start', exact: true }).waitFor();
    await next.click();
    await next.click();
    await page.getByRole('heading', { name: 'All blocks done' }).waitFor();
    assert.equal(await page.getByText('Workout marked as done.').isVisible(), false);
    await page.getByRole('button', { name: 'Mark as done' }).click();
    await page.getByText('Workout marked as done.').waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a workout editor that fails to download keeps Back and Save, and retries with a fresh import', async () => {
  const { context, errors, close } = await openFixture({ width: 1440, height: 900 });
  try {
    await context.addInitScript(() => { window.failBuilderImports = 1; });
    const page = await context.newPage();
    await page.goto(`${origin}/?share`);
    const edit = page.getByRole('button', { name: 'Edit and save to My workouts' });
    const builder = page.getByRole('region', { name: 'Workout builder' });
    const failure = page.getByRole('alert').filter({ hasText: 'Could not load the workout editor.' });
    const back = page.getByRole('button', { name: 'Back to preview' });
    const save = page.getByRole('button', { name: 'Save to My workouts', exact: true });
    const imports = () => page.evaluate(() => window.builderImports ?? 0);
    await edit.waitFor();
    assert.equal(await imports(), 0, 'the preview does not load the builder');

    await edit.click();
    await failure.waitFor();
    await expect(back).toBeEnabled();
    await expect(save).toBeEnabled();
    assert.equal(await builder.count(), 0);

    await failure.getByRole('button', { name: 'Try again' }).click();
    await builder.waitFor();
    await failure.waitFor({ state: 'detached' });
    assert.equal(await imports(), 2);

    // The loaded builder is kept: reopening the editor does not import it again.
    await back.click();
    await edit.click();
    await builder.waitFor();
    assert.equal(await imports(), 2);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
