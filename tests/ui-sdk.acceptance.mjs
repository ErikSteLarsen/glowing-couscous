import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

// Isolated real components: router navigation is outside this interaction test.
for (const width of [390, 1440]) test(`TempoBuilder controls preserve keyboard, focus, and workout actions at ${width}px`, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'tempobuilder-ui-'));
  let browser;
  try {
    await build({ entryPoints: ['tests/fixtures/ui-sdk.tsx'], bundle: true, outfile: join(directory, 'fixture.js'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' }, plugins: [{ name: 'router', setup(builder) {
      builder.onResolve({ filter: /^next\/navigation$/ }, () => ({ path: 'router', namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const useRouter = () => ({ refresh() {} });' }));
    } }] });
    const fixture = await readFile(join(directory, 'fixture.js'));
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const origin = 'http://localhost';
    await context.route(`${origin}/**`, async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/fixture.js') await route.fulfill({ body: fixture, contentType: 'text/javascript' });
      else await route.fulfill({ body: '<div id="root"></div><script src="/fixture.js"></script>', contentType: 'text/html' });
    });
    let page = await context.newPage();
    context.setDefaultTimeout(7500);
    const errors = [];
    context.on('page', (opened) => opened.on('pageerror', (error) => errors.push(error.message)));
    page.on('pageerror', (error) => errors.push(error.message));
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

    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'bluetooth', {
        value: {
          requestDevice() {
            if (!navigator.userActivation.isActive) throw new Error('Missing user activation');
            throw new DOMException('Pairing denied', 'NotAllowedError');
          },
        },
      });
    });
    const rideUrl = `${origin}/?${width < 640 ? 'ride' : 'free'}`;
    const rideKey = `tempo-ride-v2-1-${width < 640 ? '1' : 'free'}`;
    await page.goto(rideUrl);
    const connections = page.getByRole('button', { name: 'Connections' });
    const connectionsDialog = page.getByRole('dialog', { name: 'Connections' });
    await connections.focus();
    await page.keyboard.press('Enter');
    await connectionsDialog.getByRole('button', { name: 'Connect trainer / power' }).click();
    await connectionsDialog.getByText('Pairing denied').waitFor();
    assert.equal(await connectionsDialog.getByRole('button', { name: 'Connect heart rate' }).isVisible(), true);
    assert.equal(await connectionsDialog.getByRole('button', { name: 'Connect cadence' }).isVisible(), true);
    await page.keyboard.press('Escape');
    await connectionsDialog.waitFor({ state: 'hidden' });
    assert.equal(await connections.evaluate(el => el === document.activeElement), true);
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 2000));
    await page.getByRole('button', { name: 'Start without devices' }).click();
    const readCheckpoint = async (tab, expected) => {
      await expect.poll(() => tab.evaluate(async (key) => {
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
          const json = await new Promise((resolve, reject) => {
            read.onsuccess = () => resolve(read.result);
            read.onerror = () => reject(read.error);
          });
          return JSON.parse(json ?? 'null')?.recording.timerSec ?? null;
        } finally {
          db.close();
        }
      }, rideKey)).toBe(expected);
    };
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
    await page.goto(rideUrl);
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
      assert.equal(await page.getByRole('button', { name: 'Restore paused ride' }).isVisible(), true);
      await page.getByRole('button', { name: 'Save what I have' }).click();
    }
    await page.getByRole('alert').filter({ hasText: 'Save rejected' }).waitFor();
    await readCheckpoint(page, 61);
    await page.evaluate(() => {
      window.fetch = async (_url, options) => {
        const body = JSON.parse(options.body);
        if (body.plannedSessionId !== 1 || body.durationSec !== 61) return Response.json({ error: 'Wrong recovered ride' }, { status: 400 });
        return Response.json({ sessionId: 1 });
      };
    });
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.getByText('Saved. The workout is marked as done.').waitFor();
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

    await page.clock.resume();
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
    await browser?.close();
    await rm(directory, { recursive: true, force: true });
  }
});
