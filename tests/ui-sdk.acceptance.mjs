import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';
import { expect } from '@playwright/test';
import { openRouteStep } from '../scripts/ride-setup.mjs';
import { installRideBluetooth } from './fixtures/ride-bluetooth.mjs';
import { openFixture, origin } from './fixtures/open-fixture.mjs';
import { COURSES } from '../lib/ride/virtual-course.ts';

test('ride setup keeps the workout visible and remembers devices, screen and route across steps', async () => {
  const { context, errors, close } = await openFixture({ width: 1440, height: 900 }, { styled: true });
  try {
    await context.addInitScript(installRideBluetooth);
    const page = await context.newPage();
    await page.goto(`${origin}/?ride`);
    const button = name => page.getByRole('button', { name, exact: true });
    const profile = page.getByRole('region', { name: 'Workout profile' });
    const screens = page.getByRole('group', { name: 'Screen' }).getByRole('button');
    const current = page.locator('[aria-current="step"]');
    await expect(current).toContainText('Devices');
    await expect(profile).toBeVisible();
    const connect = page.getByRole('button', { name: /^Connect / });
    await expect(connect).toHaveCount(3);
    const styles = await connect.evaluateAll(nodes => nodes.map(node => {
      const { backgroundColor, border, color } = getComputedStyle(node);
      return { backgroundColor, border, color };
    }));
    assert.equal(styles[0].backgroundColor, 'rgba(0, 0, 0, 0)');
    assert.match(styles[0].border, /^1px solid/);
    assert.deepEqual(styles, Array(3).fill(styles[0]));
    await button('Connect trainer / power').click();
    await page.getByText(/Tacx Flux/).waitFor();
    await button('Next').press('Enter');
    await expect(current).toContainText('Screen');
    await expect(page.getByRole('heading', { name: 'Choose your screen' })).toBeFocused();
    await expect(page.getByText('You can switch any time during the ride.')).toBeVisible();
    await expect(profile).toBeVisible();
    await expect(screens).toHaveText(['Route', 'Data', 'YouTube']);
    await expect(button('Route')).toHaveAttribute('aria-pressed', 'true');
    await button('Data').press('Space');
    await button('Next').click();
    await expect(current).toContainText('Route');
    await expect(profile).toBeVisible();
    const flats = page.getByRole('button', { name: /^Riverside Flats/ });
    await flats.click();
    await button('Back').click();
    await expect(button('Data')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /Devices.*Tacx Flux/ }).click();
    await expect(button('Disconnect trainer / power')).toBeVisible();
    await openRouteStep(page);
    await expect(flats).toHaveAttribute('aria-pressed', 'true');
    await button('Start ride').click();
    await expect(button('View: Data only')).toBeVisible();
    await page.close();

    const phone = await context.newPage();
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(`${origin}/?free`);
    await phone.getByRole('button', { name: 'Next', exact: true }).click();
    const choices = phone.getByRole('group', { name: 'Screen' }).getByRole('button');
    await expect(choices).toHaveText(['Route', 'Data']);
    await expect(choices.last()).toHaveAttribute('aria-pressed', 'true');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('ride setup is one centered column that fits the screen, with the session under the steps', async () => {
  const { newContext, errors, close } = await openFixture({ width: 1440, height: 900 }, { styled: true });
  try {
    // A profile each: one browser allows one ride at a time.
    await Promise.all(['ride', 'free'].flatMap((kind) => [[1440, 900], [1280, 720], [768, 1024]].map(async ([width, height]) => {
      const context = await newContext({ viewport: { width, height } });
      await context.addInitScript(installRideBluetooth);
      const page = await context.newPage();
      await page.goto(`${origin}/?${kind}${kind === 'ride' ? '&courseTargets' : ''}`);
      const at = `${kind} at ${width}x${height}`;
      const card = page.locator('section[aria-labelledby="setup-heading"]');
      const session = page.getByRole('region', { name: 'This ride' });
      const action = card.getByRole('button').last();
      await expect(card.getByText('Your trainer may send this')).toBeVisible();
      await page.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await card.getByText('Live, 210 W').waitFor();
      const places = [];
      for (const step of ['Devices', kind === 'free' ? 'Settings' : 'Screen', 'Route']) {
        await expect(page.locator('[aria-current="step"]')).toContainText(step);
        const [cardBox, sessionBox, actionBox] = await Promise.all([card, session, action].map((item) => item.boundingBox()));
        assert.ok(Math.abs(cardBox.x + cardBox.width / 2 - width / 2) <= 1, `${step} is centered, ${at}`);
        assert.ok(sessionBox.y >= cardBox.y + cardBox.height, `the session sits under ${step}, ${at}`);
        assert.ok(sessionBox.y + sessionBox.height <= height, `the session fits under ${step}, ${at}`);
        places.push(Math.round(actionBox.y));
        if (step === 'Route' && process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `route-${kind}-${width}.png`) });
        if (step === 'Route') {
          const routes = page.getByRole('group', { name: 'Route' }), last = routes.getByRole('button').last();
          await last.click();
          await expect(last).toHaveAttribute('aria-pressed', 'true');
          await expect(last).toBeInViewport();
          if (process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `route-last-${kind}-${width}.png`) });
        }
        if (step !== 'Route') await action.click();
      }
      if (kind === 'free') assert.equal(new Set(places).size, 1, `the main button stays put, ${at}: ${places}`);
      else assert.ok(places[1] < places[0], `the short Screen step has a shorter card, ${at}: ${places}`);
      if (kind === 'free') {
        await expect(session).toHaveText(/^Free ride/);
        await expect(page.getByRole('group', { name: 'Route' }).getByRole('button')).toHaveText(Object.values(COURSES).map(({ name }) => new RegExp(`^${name}`)));
      } else await expect(session.getByRole('region', { name: 'Workout profile' })).toBeVisible();
      await context.close();
    })));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

for (const [width, height] of [[1440, 900], [390, 844]]) test(`busiest routes come first, without moving tiles when counts arrive late, at ${width}px`, async () => {
  const { context, errors, close } = await openFixture({ width, height }, { styled: true });
  try {
    const riding = { kongsberg: { count: 3, riders: [] }, drammen: { count: 1, riders: [] } };
    const answer = Promise.withResolvers();
    await context.route(`${origin}/api/ride-together`, async (route) => {
      await answer.promise;
      await route.fulfill({ json: { settings: { enabled: false, alias: '', sharePower: false }, riding } });
    });
    const page = await context.newPage();
    await page.goto(`${origin}/?free&together`);
    await openRouteStep(page);
    const routes = page.getByRole('group', { name: 'Route' }), tiles = routes.getByRole('button');
    const names = (courses) => courses.map(({ name }) => new RegExp(`^${name}`));
    const usual = Object.values(COURSES);
    await expect(tiles).toHaveText(names(usual));
    const places = () => tiles.evaluateAll((nodes) => nodes.map((node) => { const { x, y, width, height } = node.getBoundingClientRect(); return [node.title, x, y, width, height]; }));
    const before = await places();
    answer.resolve();
    await expect(routes.getByText('3 online')).toBeVisible();
    assert.deepEqual(await places(), before, 'late counts move no tile');

    const chosen = routes.getByRole('button', { name: /^Hokksund/ });
    await chosen.click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).press('Enter');
    const busiest = [COURSES.kongsberg, COURSES.drammen];
    await expect(tiles).toHaveText(names([...busiest, ...usual.filter((course) => !busiest.includes(course))]));
    await expect(page.getByRole('heading', { name: 'Choose your route' })).toBeFocused();
    await expect(chosen).toHaveAttribute('aria-pressed', 'true');
    await expect(chosen).toBeInViewport();
    if (process.env.UI_SCREENSHOT_DIR) {
      await routes.evaluate((node) => { node.scrollTop = 0; });
      await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `route-busiest-${width}.png`) });
    }
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('course shows the active workout and next block, then clears them in free ride', async () => {
  const { context, errors, close } = await openFixture({ width: 1280, height: 800 });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.Worker = undefined;
      // Retain pixels so the test can inspect a frame after Chromium composites it.
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, options) {
        return context.call(this, kind, kind === 'webgl2' ? { ...options, preserveDrawingBuffer: true } : options);
      };
    });
    await page.clock.install();
    await page.goto(`${origin}/?ride&courseTargets`);
    await page.clock.pauseAt(new Date(Date.now() + 2000));
    const from = join(process.cwd(), 'app/globals.css');
    const { css } = await postcss([tailwindcss()]).process(await readFile(from, 'utf8'), { from });
    await page.addStyleTag({ content: css });
    await openRouteStep(page, 'Route');
    await page.getByRole('button', { name: 'Start without devices' }).click();
    const course = page.getByRole('group', { name: /Virtual course/ });
    const panel = course.getByRole('region', { name: 'Course workout' });
    await expect(panel).toContainText('Warm-up');
    await expect(panel).toContainText('0:02');
    await expect(panel).toContainText('Steady');
    await expect(panel).toContainText('140 W');
    await expect(panel).toContainText('180→230 W');
    const webgl = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
    if (webgl) {
      const scene = course.locator('canvas').last();
      await expect(scene).toBeVisible();
      const painted = await scene.evaluate(canvas => {
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.drawImage(canvas, 0, 0, 16, 16);
        return new Set(ctx.getImageData(0, 0, 16, 16).data).size > 16;
      });
      assert.ok(painted, 'WebGL rendered a course frame');
      const loss = await scene.evaluateHandle(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context'));
      if (await loss.evaluate(extension => !!extension)) {
        await loss.evaluate(extension => extension.loseContext());
        await expect(scene).toBeHidden();
        await expect(panel).toBeVisible();
        await loss.evaluate(extension => extension.restoreContext());
        await expect(scene).toBeVisible();
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(scene).toBeHidden();
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(scene).toBeVisible();
    }
    if (process.env.UI_SCREENSHOT_DIR) {
      await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, 'course-targets.png') });
    }
    await page.keyboard.press('n');
    await expect(panel).toContainText('Block 2 / 2');
    await expect(panel).toContainText('Free ride');
    for (const [width, height] of [[1280, 800], [1024, 640], [375, 667], [320, 568]]) {
      await page.setViewportSize({ width, height });
      // The phone layout remounts the lazy course. Advance through React’s Suspense delay.
      await page.clock.runFor(400);
      await expect(panel).toBeVisible();
      const bounds = await course.boundingBox();
      for (const item of [panel, course.locator('[data-course-map]')]) {
        const box = await item.boundingBox();
        assert.ok(box.y >= bounds.y && box.y + box.height <= bounds.y + bounds.height + 1, `course clips at ${width}`);
      }
      if (process.env.UI_SCREENSHOT_DIR) {
        await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `course-${width}.png`), fullPage: true });
      }
    }
    await page.getByRole('button', { name: 'Next block', exact: true }).click();
    await expect(panel).toHaveCount(0);
    await expect(course).toBeVisible();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('the ride header stays on one row and moves what does not fit into the menu', async () => {
  const { context, errors, close } = await openFixture({ width: 1440, height: 800 }, { styled: true });
  const order = ['fullscreen', 'settings', 'switch', 'trainer', 'view', 'workout', 'devices'];
  try {
    await context.addInitScript(installRideBluetooth);
    await Promise.all(['?ride', '?free'].map(async (url) => {
      const page = await context.newPage();
      await page.goto(`${origin}/${url}`);
      const setup = page.getByRole('region', { name: 'Connect your devices' });
      await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await setup.getByRole('button', { name: 'Connect heart rate' }).click();
      await setup.getByText('HRM-Pro').waitFor();
      await setup.getByText('Live', { exact: false }).waitFor();
      await openRouteStep(page, 'Data');
      await page.getByRole('button', { name: /^Start (free )?ride$/ }).click();
      await page.getByRole('button', { name: 'Pause', exact: true }).first().waitFor();

      const header = () => page.evaluate(() => {
        const row = document.querySelector('header [data-control]').parentElement;
        const shown = [...row.children].filter((child) => getComputedStyle(child).visibility !== 'hidden');
        const boxes = shown.map((child) => child.getBoundingClientRect());
        return {
          collapsed: [...row.querySelectorAll('[data-control]')].filter((item) => item.inert).map((item) => item.dataset.control),
          all: [...row.querySelectorAll('[data-control]')].map((item) => item.dataset.control),
          inOrder: boxes.every((box, index) => !index || box.left >= boxes[index - 1].right - 0.5),
          oneRow: Math.max(...boxes.map((box) => box.top)) < Math.min(...boxes.map((box) => box.bottom)),
          inside: boxes.at(-1).right <= row.getBoundingClientRect().right + 0.5,
          titleWidth: boxes[0].width,
          pageOverflow: document.documentElement.scrollWidth > innerWidth,
          heights: shown.slice(1).map((child) => `${child.dataset.control ?? 'more'} ${child.getBoundingClientRect().height}`),
        };
      });
      for (const width of [1920, 1440, 1280, 1100, 1024, 900, 768, 700, 641, 560, 430, 390, 360, 320, 1440]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(async () => {
          const { all, collapsed, titleWidth, heights, ...fits } = await header();
          // The desktop header never puts the trainer's controls in the menu.
          const keepsTrainer = width >= (url === '?ride' ? 640 : 768);
          const expected = order.filter((id) => all.includes(id) && !(keepsTrainer && id === 'trainer')).slice(0, collapsed.length);
          const sizes = new Set(heights.map((item) => item.split(' ')[1]));
          return {
            ...fits, title: titleWidth >= 115, firstToGo: expected.every((id) => collapsed.includes(id)),
            trainerKept: !keepsTrainer || !collapsed.includes('trainer'),
            // Names the buttons that differ. Phones show the devices without a frame, so they are left out.
            unevenHeights: width >= 640 && sizes.size > 1 ? heights : [],
          };
        }, { message: `${url} header at ${width}px` }).toEqual({ inOrder: true, oneRow: true, inside: true, pageOverflow: false, title: true, firstToGo: true, trainerKept: true, unevenHeights: [] });
        if (width === 1440) await expect.poll(async () => (await header()).collapsed, { message: 'everything fits on a wide screen' }).toEqual([]);
        if (process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `header-${url.slice(1)}-${width}.png`) });
      }

      if (url === '?ride') {
        await page.setViewportSize({ width: 700, height: 800 });
        const more = page.getByRole('button', { name: 'More ride controls' });
        await more.click();
        const menu = page.getByRole('menu', { name: 'More ride controls' });
        if (process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, 'header-menu.png') });
        // Letters typed in the menu are not ride shortcuts.
        const block = page.getByRole('region', { name: 'Current block' }).first();
        const before = await page.getByRole('heading', { level: 2 }).first().textContent().catch(() => null);
        await page.keyboard.press('b');
        assert.equal(await page.getByRole('heading', { level: 2 }).first().textContent().catch(() => null), before);
        await menu.getByRole('menuitem', { name: 'Settings' }).click();
        const settings = page.getByRole('dialog', { name: 'Settings' });
        await expect(settings.getByRole('region', { name: 'Keyboard shortcuts' })).toBeVisible();
        await expect(settings.getByRole('checkbox', { name: 'Coaching cues' })).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(more).toBeFocused();
        await expect(block.or(page.locator('main')).first()).toBeVisible();
      }
      if (url === '?free') {
        await page.setViewportSize({ width: 390, height: 800 });
        await page.getByRole('button', { name: 'More controls and data' }).click();
        const sheet = page.getByRole('dialog', { name: 'Ride controls' });
        await sheet.getByRole('group', { name: 'Trainer mode' }).getByRole('button', { name: 'Incline' }).click();
        await expect(sheet.getByRole('button', { name: 'Incline', exact: true })).toHaveAttribute('aria-pressed', 'true');
        if (process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, 'header-sheet.png') });
        await expect(sheet.getByRole('region', { name: 'Keyboard shortcuts' })).toBeAttached();
      }
      await page.close();
    }));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('the desktop course fills the whole screen, with the header, the controls and the profile over the scene', async () => {
  const { context, errors, close } = await openFixture({ width: 1440, height: 900 }, { styled: true });
  try {
    // A trainer Tempo can control, so the row holds ERG and its stepper too.
    await context.addInitScript(installRideBluetooth, { ftmsTrainer: true });
    await Promise.all(['ride', 'free'].map(async (kind) => {
      const page = await context.newPage();
      await page.goto(`${origin}/?${kind}${kind === 'ride' ? '&ergPrompt' : ''}`);
      const setup = page.getByRole('region', { name: 'Connect your devices' });
      await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await setup.getByText('Live', { exact: false }).waitFor();
      await openRouteStep(page, 'Route');
      await page.getByRole('button', { name: /^Start (free )?ride$/ }).click();
      const course = page.getByRole('group', { name: /Virtual course/ });
      const controls = page.getByRole('region', { name: 'Ride controls' });
      const profile = course.getByRole('region', { name: /profile$/ });
      const header = page.locator('header');
      const pause = controls.getByRole('button', { name: 'Pause', exact: true });
      await pause.waitFor();
      await profile.waitFor();
      // A message on a line of its own under the ride buttons must not push the lower panels out of view.
      await page.setViewportSize({ width: 1024, height: 640 });
      await course.evaluate((scene) => {
        for (let stage = scene; stage; stage = stage.parentElement) {
          const covered = stage.style.getPropertyValue('--course-controls');
          if (covered) scene.style.setProperty('--course-controls', `${Number.parseFloat(covered) + 52}px`);
        }
      });
      await expect.poll(async () => {
        const [scene, chart] = await Promise.all([course.boundingBox(), profile.boundingBox()]);
        return chart.y + chart.height <= scene.y + scene.height;
      }, { message: `${kind}: chart stays in view under a notice` }).toBe(true);
      await course.evaluate((scene) => scene.style.removeProperty('--course-controls'));
      for (const [width, height] of [[1920, 1080], [1440, 900], [1280, 800], [1024, 640], [800, 900], [768, 1024]]) {
        await page.setViewportSize({ width, height });
        const at = `${kind} at ${width}x${height}`;
        await expect.poll(async () => {
          const [scene, top, row, speed, chart] = await Promise.all([course, header, controls, course.getByText('km/h'), profile].map((item) => item.boundingBox()));
          const [bar, backed] = await header.evaluate((node) => {
            const { backgroundColor, borderBottomColor } = getComputedStyle(node);
            // The title and every control shown keep a dark backing over a bright scene.
            const shown = [...node.querySelectorAll('.ride-header-title, [data-control]:not([inert]), [data-more]')];
            return [[backgroundColor, borderBottomColor], shown.length > 1 && shown.every((item) => getComputedStyle(item).backgroundColor === 'rgba(11, 15, 21, 0.8)')];
          });
          return {
            edgeToEdge: scene.x === 0 && scene.width === width,
            fromTheTop: scene.y === 0,
            toTheBottom: Math.abs(scene.y + scene.height - height) <= 1,
            // The header has no bar of its own; the scene shows through it.
            behindTheHeader: top.y === 0 && bar.every((color) => color === 'rgba(0, 0, 0, 0)'),
            backed,
            controlsUnderHeader: Math.abs(row.y - (top.y + top.height)) <= 1,
            readingsBelowControls: speed.y >= row.y + row.height,
            tall: scene.height >= height * 0.65,
            chartInside: chart.y > scene.y && chart.y + chart.height <= scene.y + scene.height,
          };
        }, { message: at }).toEqual({ edgeToEdge: true, fromTheTop: true, toTheBottom: true, behindTheHeader: true, backed: true, controlsUnderHeader: true, readingsBelowControls: true, tall: true, chartInside: true });
        // Measured together: the ERG hint and its buttons may leave the row at any moment.
        const buttons = await controls.getByRole('button').evaluateAll((nodes) => nodes.map((node) => {
          const { left, right } = node.getBoundingClientRect();
          return { left, right };
        }));
        assert.ok(buttons.length > 0 && buttons.every(({ left, right }) => left >= 0 && right <= width), `controls stay on screen, ${at}`);
        // 16 px above the bar, then its buttons with the panels' own 12 px over and under them.
        if (width >= 1280) assert.ok((await controls.boundingBox()).height <= 80, `one row of controls, ${at}`);
        const room = await pause.evaluate((node) => {
          const bar = node.closest('[class*="rounded-lg"][class*="bg-"]:not(button)').getBoundingClientRect(), button = node.getBoundingClientRect();
          return [button.top - bar.top, bar.bottom - button.bottom];
        });
        if (width >= 1280) assert.deepEqual(room.map(Math.round), [12, 12], `the bar has the panels' padding, ${at}`);
        if (process.env.UI_SCREENSHOT_DIR) await page.screenshot({ path: join(process.env.UI_SCREENSHOT_DIR, `stage-${kind}-${width}.png`) });
      }
      await expect(controls.getByRole('button', { name: 'Finish', exact: true })).toBeVisible();
      if (kind === 'ride') {
        const trainer = header.getByRole('group', { name: 'Trainer control' });
        await expect(trainer.getByRole('button', { name: 'ERG on' })).toBeVisible();
        await expect(trainer).toContainText('0%');
      }
      await pause.click();
      await expect(controls.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
      await page.close();
    }));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('onboarding previews advance in whole seconds and settle after a short sample', async () => {
  const { context, errors, close } = await openFixture({ width: 390, height: 844 });
  try {
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?onboarding`);
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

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
    await openRouteStep(page);
    await start.waitFor();
    for (let round = 0; round < 3; round += 1) {
      await page.getByRole('button', { name: 'Remount ride' }).click();
      await openRouteStep(page);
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
      await page.goto(`${origin}/athlete/activity?q=zz`);
      await page.clock.pauseAt(new Date(Date.now() + 2000));
      return { page, search: page.getByRole('searchbox', { name: 'Search activities' }) };
    };
    const replaced = (page) => page.evaluate(() => window.replaced ?? []);

    await t.test('Clear empties the field and nothing searches for the old text', async () => {
      const { page, search } = await open();
      await search.fill('zzz');
      await page.getByRole('link', { name: 'Clear search' }).click();
      await page.clock.runFor(1000);
      assert.deepEqual(await replaced(page), []);
      assert.equal(await search.inputValue(), '');
      await search.fill('hills');
      await page.clock.runFor(300);
      assert.deepEqual(await replaced(page), ['/athlete/activity?q=hills']);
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
for (const width of [390, 1440]) test(`Tempo controls preserve keyboard, focus, and workout actions at ${width}px`, async () => {
  const { context, errors, close } = await openFixture({ width, height: 900 }, { styled: true });
  try {
    let page = await context.newPage();
    await page.goto(origin);
    const setting = page.getByRole('switch', { name: 'Weekly summary' });
    await setting.focus();
    await page.keyboard.press('Space');
    assert.equal(await setting.getAttribute('aria-checked'), 'true');
    assert.equal(await page.getByRole('switch', { name: 'Disabled setting' }).isDisabled(), true);
    await page.addInitScript(installRideBluetooth, { cancelTrainerOnce: true });
    // Playwright controls page timers only. Exercise the production interval fallback.
    await context.addInitScript(() => { window.Worker = undefined; });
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
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start without devices' }).click();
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
      // The picker is named Switch workout once a workout runs, so look for any open dialog.
      await expect(page.getByRole('button', { name: 'End workout' })).toBeVisible();
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    }
    // The two-second warm-up ends one second later when starting from free ride.
    // This lap boundary resets the periodic writer's five-second deadline.
    const lapEnd = width < 640 ? 2 : 3;
    const recoveredSeconds = lapEnd + 60;
    await page.clock.runFor((lapEnd - 1) * 1000);
    await readCheckpoint(page, lapEnd);
    // Let each asynchronous IndexedDB write finish before advancing the next interval.
    for (let second = lapEnd + 5; second <= recoveredSeconds; second += 5) {
      await page.clock.runFor(5000);
      await readCheckpoint(page, second);
    }
    // Crash between snapshots, with four more seconds still in memory.
    await page.clock.runFor(4000);
    await readCheckpoint(page, recoveredSeconds);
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
    await page.getByText(`1:0${lapEnd}`, { exact: true }).waitFor();
    const discard = page.getByRole('button', { name: 'Discard…', exact: true });
    await discard.click();
    const discardDialog = page.getByRole('alertdialog', { name: 'Discard this unsaved ride?' });
    await discardDialog.waitFor();
    const keepRide = discardDialog.getByRole('button', { name: 'Keep ride' });
    assert.equal(await keepRide.evaluate((button) => button === document.activeElement), true);
    await keepRide.click();
    await discardDialog.waitFor({ state: 'hidden' });
    await readCheckpoint(page, recoveredSeconds);

    await page.evaluate(() => {
      window.fetch = async () => new Response(JSON.stringify({ error: 'Save rejected' }), { status: 409 });
    });
    if (width < 640) {
      await page.getByRole('button', { name: 'Restore paused ride' }).click();
      await page.getByRole('button', { name: 'Resume', exact: true }).waitFor();
      const finishButton = page.getByRole('button', { name: 'Finish ride', exact: true });
      await finishButton.click();
      const finishDialog = page.getByRole('dialog', { name: 'Finish this ride?' });
      assert.deepEqual(await finishDialog.getByRole('button').allTextContents(), ['Cancel', 'Finish and save']);
      await finishDialog.getByRole('button', { name: 'Cancel' }).click();
      await finishDialog.waitFor({ state: 'hidden' });
      await readCheckpoint(page, recoveredSeconds);
      await finishButton.click();
      await finishDialog.getByRole('button', { name: 'Finish and save' }).click();
    } else {
      await page.getByText('The workout could not be restored.', { exact: false }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Restore paused ride' }).count(), 0);
      await page.getByRole('button', { name: 'Save what I have' }).click();
    }
    await page.getByRole('alert').filter({ hasText: 'Save rejected' }).waitFor();
    await readCheckpoint(page, recoveredSeconds);
    // Nothing destructive sits beside the save action; the unsaved ride is discarded from Ride instead.
    assert.equal(await discard.count(), 0);
    await expect(page.getByRole('link', { name: 'Back to Home', exact: true }).last()).toHaveAttribute('href', '/athlete');
    const ridePage = await context.newPage();
    await ridePage.goto(`${origin}/?notice`);
    await ridePage.getByRole('button', { name: 'Discard…', exact: true }).waitFor();
    await ridePage.close();
    if (width >= 640) {
      const { recording } = JSON.parse(await readCheckpointJson(page));
      assert.deepEqual(recording.segments.map(({ kind, startSec, endSec }) => [kind, startSec, endSec]), [
        ['free', 0, 1], ['workout', 1, recoveredSeconds],
      ]);
    }
    await page.evaluate((seconds) => {
      window.fetch = async (_url, options) => {
        const body = JSON.parse(options.body);
        if (body.plannedSessionId !== 1 || body.durationSec !== seconds) return Response.json({ error: 'Wrong recovered ride' }, { status: 400 });
        return Response.json({ sessionId: 42 });
      };
    }, recoveredSeconds);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.getByText('Saved and added to My activities.').waitFor();
    await expect(page.getByRole('link', { name: 'Open saved ride' })).toHaveAttribute('href', '/athlete/session/42');
    await readCheckpoint(page, null);

    await page.reload();
    await openRouteStep(page, 'Data');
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
    await openRouteStep(page, 'Data');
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
      await page.getByText('Saved and added to My activities.', { exact: false }).waitFor();
      assert.equal(await page.evaluate((key) => localStorage.getItem(key), rideKey), json);
      await page.reload();
      await page.getByRole('heading', { name: 'This ride was already saved' }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Save what I have' }).count(), 0);

      await page.goto(rideUrl);
      await readCheckpoint(page, 1);
      await page.getByRole('button', { name: 'Remove device copy' }).click();
      await openRouteStep(page, 'Data');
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
      await setup.getByText(/Tacx Flux.*power only/).waitFor();
      await expect(setup.getByText('Live, 210 W')).toBeVisible();
      const disconnectTrainer = setup.getByRole('button', { name: 'Disconnect trainer / power' });
      assert.equal(await disconnectTrainer.evaluate(el => el === document.activeElement), true);
      await setup.getByRole('button', { name: 'Connect heart rate' }).click();
      await setup.getByText('HRM-Pro').waitFor();
      await openRouteStep(page, 'Route');
      await page.getByRole('button', { name: 'Start ride', exact: true }).click();
      await page.getByRole('group', { name: /Virtual course/ }).waitFor();
      const paired = page.getByRole('button', { name: 'Devices: Trainer / power: Tacx Flux (live), Heart rate: HRM-Pro' }).first();
      await paired.click();
      await devicesDialog.getByRole('button', { name: 'Disconnect heart rate' }).click();
      await devicesDialog.getByRole('button', { name: 'Close', exact: true }).click();
      await page.getByRole('button', { name: 'Devices: Trainer / power: Tacx Flux (live)', exact: true }).first().waitFor();

      await page.goto(`${origin}/?ride&free`);
      await setup.getByRole('button', { name: 'Connect cadence' }).click();
      await setup.getByText('Garmin Cadence').waitFor();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('button', { name: 'Incline', exact: true }).click();
      await page.getByRole('button', { name: 'Increase Incline 0.5%' }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('button', { name: 'Start free ride', exact: true }).click();
      await page.getByRole('button', { name: 'Devices: Cadence: Garmin Cadence', exact: true }).first().waitFor();
      // The widest phone layout has room for every header menu; narrower ones move them to Ride controls.
      if (width < 640) await page.setViewportSize({ width: 700, height: 900 });
      const mode = page.getByRole('button', { name: /^Trainer mode:/ });
      await expect(mode).toHaveAccessibleName('Trainer mode: Incline');
      await mode.press('Enter');
      const modes = page.getByRole('menu', { name: 'Trainer mode' });
      await expect(modes.getByRole('menuitemradio')).toHaveText(['No ERG', 'ERG', 'Incline']);
      await expect(modes.getByRole('menuitemradio', { checked: true })).toBeFocused();
      await page.keyboard.press('v');
      await expect(modes).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(mode).toBeFocused();
      // Without a trainer the mode and value stay changeable, and the screen says why nothing happens yet.
      await expect(page.getByText('Connect a smart trainer to control resistance. Your choice is kept.').first()).toBeVisible();
      await expect(page.getByRole('group', { name: 'Incline', exact: true })).toContainText('0.5 %');
      await page.getByRole('button', { name: 'Increase Incline 0.5%' }).click();
      await expect(page.getByRole('group', { name: 'Incline', exact: true })).toContainText('1.0 %');
      await page.getByRole('button', { name: 'Decrease Incline 0.5%' }).click();
      await page.keyboard.press('e');
      await expect(mode).toHaveAccessibleName('Trainer mode: No ERG');
      await expect(page.getByRole('group', { name: 'Incline', exact: true })).toHaveCount(0);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('tempo.ride.free'))), { mode: 'free', gradePct: 0.5, watts: 150 });

      await mode.click();
      await modes.getByRole('menuitemradio', { name: 'ERG', exact: true }).click();
      await expect(mode).toHaveAccessibleName('Trainer mode: ERG');
      await expect(page.getByRole('button', { name: 'Increase ERG power 5 W' })).toBeVisible();
      const view = page.getByRole('button', { name: /^View:/ });
      await view.click();
      const views = page.getByRole('menu', { name: 'View' });
      await expect(views.getByRole('menuitemradio')).toHaveText(width < 768
        ? ['Ride a course', 'Data only'] : ['Ride a course', 'Data only', 'YouTube']);
      await page.keyboard.press('e');
      await expect(mode).toHaveAccessibleName('Trainer mode: ERG');
      await views.getByRole('menuitemradio', { name: 'Data only' }).click();
      await expect(view).toHaveAccessibleName('View: Data only');

      // The phone layout keeps the settings in its Ride controls sheet.
      const gear = page.getByRole('button', { name: width < 768 ? 'More controls and data' : 'Settings' });
      const settings = page.getByRole('dialog', { name: width < 768 ? 'Ride controls' : 'Settings' });
      await expect(page.locator('kbd:visible')).toHaveCount(0);
      await gear.click();
      await expect(settings.locator('kbd')).toHaveText(['Space', 'B', 'N', 'E', '+', '−', 'V', 'F']);
      for (const key of ['e', '+', 'v', 'f']) await page.keyboard.press(key);
      await expect(settings).toBeVisible();
      await settings.getByRole('button', { name: 'Close' }).click();
      await expect(gear).toBeFocused();
      await gear.press('Enter');
      await expect(settings).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(gear).toBeFocused();
      await expect(mode).toHaveAccessibleName('Trainer mode: ERG');
      await expect(page.getByRole('group', { name: 'ERG power' })).toContainText('150 W');
      await expect(view).toHaveAccessibleName('View: Data only');
      await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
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

test('a ride finished without a connection saves by itself, on its page or from the ride list', async () => {
  const { context, errors, close } = await openFixture();
  try {
    let page = await context.newPage();
    // The device keeps the answer to "is Tempo reachable", so it also applies to the next page.
    await context.addInitScript(() => {
      const stubbed = Object.getOwnPropertyDescriptor(window, 'fetch').value;
      let current = stubbed;
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        get: () => async (url, init) => {
          if (localStorage.getItem('test-offline')) throw new TypeError('Failed to fetch');
          if (String(url) === '/api/activity-imports') {
            localStorage.setItem('test-saves', String(Number(localStorage.getItem('test-saves')) + 1));
            return Response.json({ sessionId: 42 });
          }
          if (String(url).startsWith('/api/athlete/ride-drafts')) return Response.json({ drafts: [] });
          return current(url, init);
        },
        set: (next) => { current = next; },
      });
    });
    const saves = (tab) => tab.evaluate(() => Number(localStorage.getItem('test-saves')));
    const finishOffline = async () => {
      await page.clock.install();
      await page.goto(`${origin}/?ride&free`);
      await openRouteStep(page, 'Data');
      await page.getByRole('button', { name: 'Start without devices' }).click();
      await page.clock.fastForward(1000);
      await page.evaluate(() => localStorage.setItem('test-offline', '1'));
      await page.getByRole('button', { name: 'Finish ride', exact: true }).or(page.getByRole('button', { name: 'Finish', exact: true })).first().click();
      await page.getByRole('button', { name: 'Finish and save' }).click();
      const waiting = page.getByRole('alert').filter({ hasText: 'saves by itself when the connection returns' });
      await expect(async () => {
        await page.clock.runFor(4000);
        await expect(waiting).toBeVisible({ timeout: 100 });
      }).toPass();
    };

    await finishOffline();
    // Still out of reach: a background try keeps the message.
    await page.clock.runFor(16_000);
    await page.getByRole('alert').filter({ hasText: 'saves by itself' }).waitFor();
    await page.evaluate(() => localStorage.removeItem('test-offline'));
    await page.clock.runFor(16_000);
    await page.getByText('Saved and added to My activities.').waitFor();
    assert.equal(await saves(page), 1);

    // The app closes before the connection returns; the list saves the ride once Tempo answers.
    await finishOffline();
    await page.close();
    page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?notice`);
    await page.getByRole('button', { name: 'Save what I have' }).waitFor();
    assert.equal(await saves(page), 1);
    await page.evaluate(() => localStorage.removeItem('test-offline'));
    await page.clock.runFor(16_000);
    await page.getByRole('link', { name: 'View activity' }).waitFor();
    assert.equal(await saves(page), 2);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a device copy refused for a longer online one is not sent again, and the longer one is listed', async () => {
  const { context, errors, close } = await openFixture();
  try {
    // Another device rode on after this list loaded: the server refuses the short copy, then lists the longer one.
    await context.addInitScript(() => {
      let current = Object.getOwnPropertyDescriptor(window, 'fetch').value;
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        get: () => async (url, init) => {
          if (String(url) === '/api/activity-imports') {
            if (!localStorage.getItem('test-online')) throw new TypeError('Failed to fetch');
            localStorage.setItem('test-saves', String(Number(localStorage.getItem('test-saves')) + 1));
            localStorage.setItem('test-longer', String(Date.parse(JSON.parse(init.body).startedAt)));
            return Response.json({ error: 'A longer copy of this ride is kept online.' }, { status: 409 });
          }
          if (String(url).startsWith('/api/athlete/ride-drafts')) {
            if (init?.method === 'DELETE') localStorage.removeItem('test-longer');
            const startedAtMs = Number(localStorage.getItem('test-longer'));
            return Response.json({ drafts: startedAtMs ? [{ startedAtMs, originSessionId: null, title: 'Free ride', status: 'paused', timerSec: 600, savedAtMs: startedAtMs + 600_000 }] : [] });
          }
          return current(url, init);
        },
        set: (next) => { current = next; },
      });
    });
    let page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?ride&free`);
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start without devices' }).click();
    await page.clock.fastForward(1000);
    await page.getByRole('button', { name: 'Finish ride', exact: true }).or(page.getByRole('button', { name: 'Finish', exact: true })).first().click();
    await page.getByRole('button', { name: 'Finish and save' }).click();
    const waiting = page.getByRole('alert').filter({ hasText: 'saves by itself when the connection returns' });
    await expect(async () => {
      await page.clock.runFor(4000);
      await expect(waiting).toBeVisible({ timeout: 100 });
    }).toPass();
    await page.evaluate(() => localStorage.setItem('test-online', '1'));
    await page.close();

    // The list saves the finished ride by itself, once.
    page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?notice`);
    await page.getByText('10m recorded, kept online', { exact: false }).waitFor();
    await page.getByRole('alert').filter({ hasText: 'A longer copy of this ride is kept online.' }).waitFor();
    // The short device entry gave way to the longer copy.
    assert.equal(await page.getByRole('listitem').count(), 1);
    await page.clock.runFor(16_000);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.getByText('10m recorded, kept online', { exact: false }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('test-saves')), '1');

    // Discarding the longer copy brings the device's back, without the old refusal, and still unsent.
    await page.getByRole('button', { name: 'Discard…' }).click();
    await page.getByRole('button', { name: 'Discard ride' }).click();
    await page.getByText('1s recorded, last checkpoint', { exact: false }).waitFor();
    await page.getByRole('button', { name: 'Save what I have' }).waitFor();
    assert.equal(await page.getByRole('alert').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('test-saves')), '1');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('while a finished ride cannot reach Tempo, the device copy is promised only if it was written', async () => {
  const { errors, close, newContext } = await openFixture({ width: 1280, height: 800 });
  try {
    await Promise.all([false, true].map(async (storageFull) => {
      const context = await newContext();
      await context.addInitScript((full) => {
        const stubbed = Object.getOwnPropertyDescriptor(window, 'fetch').value;
        let current = stubbed;
        Object.defineProperty(window, 'fetch', {
          configurable: true,
          get: () => async (url, init) => {
            if (String(url) === '/api/activity-imports') throw new TypeError('Failed to fetch');
            return current(url, init);
          },
          set: (next) => { current = next; },
        });
        if (!full) return;
        for (const [store, method] of [[IDBObjectStore, 'put'], [Storage, 'setItem']]) {
          store.prototype[method] = () => { throw new DOMException('Full', 'QuotaExceededError'); };
        }
      }, storageFull);
      const page = await context.newPage();
      await page.clock.install();
      await page.goto(`${origin}/?ride&free`);
      await openRouteStep(page, 'Data');
      await page.getByRole('button', { name: 'Start without devices' }).click();
      await page.clock.fastForward(1000);
      await page.getByRole('button', { name: 'Finish ride', exact: true }).or(page.getByRole('button', { name: 'Finish', exact: true })).first().click();
      await page.getByRole('button', { name: 'Finish and save' }).click();
      const status = page.getByRole('status').filter({ hasText: 'Tempo can’t be reached yet.' });
      await expect(async () => {
        await page.clock.runFor(500);
        await expect(status).toBeVisible({ timeout: 100 });
      }).toPass({ timeout: 20_000 });
      const promise = storageFull ? 'Keep this page open until it saves, or download the backup.' : 'Your ride is kept on this device';
      await expect(status).toContainText(promise);
      const failed = page.getByRole('alert').filter({ hasText: 'Could not reach Tempo.' });
      await expect(async () => {
        await page.clock.runFor(8000);
        await expect(failed).toBeVisible({ timeout: 100 });
      }).toPass({ timeout: 20_000 });
      await expect(failed).toContainText(promise);
      await expect(page.getByRole('button', { name: 'Download backup' })).toBeVisible();
    }));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('discarding a ride kept online names that copy, and leaves one that has grown since it was listed', async () => {
  const { context, errors, close } = await openFixture();
  try {
    await context.addInitScript(() => {
      let current = Object.getOwnPropertyDescriptor(window, 'fetch').value;
      window.heldSec = 600;
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        get: () => async (url, init) => {
          if (!String(url).startsWith('/api/athlete/ride-drafts')) return current(url, init);
          if (init?.method === 'DELETE') {
            const upTo = new URL(url, location.href).searchParams.get('upTo');
            if (upTo !== null && window.heldSec > Number(upTo)) return Response.json({ reason: 'continued' }, { status: 409 });
            window.heldSec = 0;
            return new Response(null, { status: 204 });
          }
          const draft = { startedAtMs: 1_800_000_000_000, originSessionId: null, title: 'Free ride', status: 'paused', timerSec: window.heldSec, heldSec: window.heldSec, savedAtMs: 1_800_000_600_000 };
          return Response.json({ drafts: window.heldSec ? [draft] : [] });
        },
        set: (next) => { current = next; },
      });
    });
    const page = await context.newPage();
    await page.goto(`${origin}/?notice`);
    await page.getByText('10m recorded, kept online', { exact: false }).waitFor();
    // Another device rides on after the list loaded.
    await page.evaluate(() => { window.heldSec = 1200; });
    const dialog = page.getByRole('alertdialog', { name: 'Discard this unsaved ride?' });
    await page.getByRole('button', { name: 'Discard…' }).click();
    await expect(dialog).toContainText('This permanently removes the copy of “Free ride” kept online.');
    await dialog.getByRole('button', { name: 'Discard ride' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.getByRole('alert').filter({ hasText: 'More of this ride has been recorded, so it was not discarded.' }).waitFor();
    await page.getByText('20m recorded, kept online', { exact: false }).waitFor();

    await page.getByRole('button', { name: 'Discard…' }).click();
    await dialog.getByRole('button', { name: 'Discard ride' }).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.getByText('kept online', { exact: false }).waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => window.heldSec), 0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('discarding a device copy leaves one recorded further online, and lists it', async () => {
  const { context, errors, close } = await openFixture();
  try {
    await context.addInitScript(() => {
      let current = Object.getOwnPropertyDescriptor(window, 'fetch').value;
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        get: () => async (url, init) => {
          if (!String(url).startsWith('/api/athlete/ride-drafts')) return current(url, init);
          // Another device has recorded more of the same ride by the time this one is discarded.
          if (init?.method === 'DELETE') {
            window.continuedAtMs = Number(new URL(url, location.href).pathname.split('/').at(-1));
            return Response.json({ reason: 'continued' }, { status: 409 });
          }
          const startedAtMs = window.continuedAtMs;
          const draft = { startedAtMs, originSessionId: null, title: 'Free ride', status: 'paused', timerSec: 1200, heldSec: 1200, savedAtMs: startedAtMs + 1_200_000 };
          return Response.json({ drafts: startedAtMs ? [draft] : [] });
        },
        set: (next) => { current = next; },
      });
    });
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?ride&free`);
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start without devices' }).click();
    await page.clock.fastForward(1000);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.getByRole('button', { name: 'Resume', exact: true }).waitFor();
    // Leave the ride page only once its checkpoint is stored.
    await expect.poll(() => page.evaluate(() => new Promise((resolve) => {
      const open = indexedDB.open('tempo-ride-checkpoints', 1);
      open.onsuccess = () => {
        const count = open.result.transaction('recordings').objectStore('recordings').count();
        count.onsuccess = () => { open.result.close(); resolve(count.result); };
      };
    }))).toBe(1);
    const dialog = page.getByRole('alertdialog', { name: 'Discard this unsaved ride?' });
    await page.goto(`${origin}/?notice`);
    await page.getByRole('button', { name: 'Discard…' }).click();
    await expect(dialog).toContainText('from this device, along with any copy kept online.');
    await dialog.getByRole('button', { name: 'Discard ride' }).click();
    await page.getByText('20m recorded, kept online', { exact: false }).waitFor();
    assert.equal(await page.getByRole('listitem').count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('a trainer problem shows over the offline notice, but not over a device that cannot store the ride', async () => {
  const { context, errors, close } = await openFixture({ width: 1280, height: 800 });
  try {
    await context.addInitScript(() => { window.Worker = undefined; });
    await context.addInitScript(installRideBluetooth);
    await context.addInitScript(() => {
      const stubbed = Object.getOwnPropertyDescriptor(window, 'fetch').value;
      let current = stubbed;
      Object.defineProperty(window, 'fetch', {
        configurable: true,
        get: () => async (url, init) => {
          if (String(url).startsWith('/api/athlete/ride-drafts')) throw new TypeError('Failed to fetch');
          return current(url, init);
        },
        set: (next) => { current = next; },
      });
      for (const [store, method] of [[IDBObjectStore, 'put'], [Storage, 'setItem']]) {
        const write = store.prototype[method];
        store.prototype[method] = function (...args) {
          if (window.storageFull) throw new DOMException('Full', 'QuotaExceededError');
          return write.apply(this, args);
        };
      }
    });
    const page = await context.newPage();
    await page.clock.install();
    await page.goto(`${origin}/?free`);
    await page.getByRole('region', { name: 'Connect your devices' }).getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start free ride' }).click();
    const controls = page.getByRole('region', { name: 'Ride controls' });
    await expect(async () => {
      await page.clock.runFor(10_000);
      await expect(controls.getByText('You’re offline.', { exact: false })).toBeVisible({ timeout: 100 });
    }).toPass({ timeout: 30_000 });

    // The trainer stops sending while still connected.
    await page.evaluate(() => { window.trainerQuiet = true; });
    await page.clock.runFor(15_000);
    await expect(controls.getByRole('button', { name: 'Reconnect trainer' })).toBeVisible();

    // The trainer drops and does not come back.
    await page.evaluate(() => {
      window.rideTrainer.gatt.connect = () => new Promise(() => {});
      window.rideTrainer.dispatchEvent(new Event('gattserverdisconnected'));
    });
    await page.clock.runFor(1000);
    await expect(controls.getByText('Trainer / power disconnected. Reconnecting…')).toBeVisible();

    await page.evaluate(() => { window.storageFull = true; });
    await expect(async () => {
      await page.clock.runFor(10_000);
      await expect(controls.getByText('this device can’t store the ride either', { exact: false })).toBeVisible({ timeout: 100 });
    }).toPass({ timeout: 30_000 });
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('Center keeps live power, block time and pause accessible with optional stats hidden', async () => {
  const { context, errors, close } = await openFixture({ width: 1280, height: 800 });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}/?ride`);
    const button = name => page.getByRole('button', { name, exact: true });
    await openRouteStep(page, 'Data');
    await button('Start without devices').click();
    await button('Pause').click();
    await expect(page.getByRole('button', { name: /^Trainer mode:/ })).toHaveCount(0);
    await expect(button('View: Data only')).toBeVisible();
    await button('Settings').click();
    await expect(page.getByRole('dialog', { name: 'Settings' })).toContainText('Toggle ERG');
    await page.keyboard.press('Escape');
    await expect(button('Settings')).toBeFocused();
    await expect(button('Resume')).toBeVisible();
    // Everything shows until the rider hides it.
    await expect(page.getByText('Block elapsed')).toBeVisible();
    await expect(page.getByText('Normalized', { exact: true })).toBeVisible();
    await button('Settings').click();
    await expect(page.getByRole('checkbox', { name: 'Keyboard shortcuts' })).toHaveCount(0);
    const display = page.getByRole('group', { name: 'Show on screen' });
    await expect(display.getByRole('button')).toHaveCount(0);
    for (const box of await display.getByRole('checkbox').all()) {
      await expect(box).toBeChecked();
      await box.uncheck();
    }
    await button('Close').click();
    await expect(page.getByText('Block elapsed')).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Live readings' })).toBeVisible();
    await expect(page.getByText('Block left', { exact: true })).toBeVisible();
    await button('Resume').click();
    await button('Settings').click();
    for (const box of await display.getByRole('checkbox').all()) await box.check();
    await button('Close').click();
    await expect(page.getByText('Block elapsed')).toBeVisible();
    await expect(page.getByText('Normalized', { exact: true })).toBeVisible();
    await expect(button('Pause')).toBeVisible();
    await button('Settings').click();
    await page.getByRole('checkbox', { name: 'Ride averages' }).uncheck();
    await button('Close').click();
    const next = await context.newPage();
    await page.close();
    await next.goto(`${origin}/?free`);
    await openRouteStep(next);
    await next.getByRole('button', { name: 'Start without devices' }).click();
    await next.getByRole('button', { name: 'Settings' }).click();
    await expect(next.getByRole('checkbox', { name: 'Ride averages' })).not.toBeChecked();
    await expect(next.getByRole('checkbox', { name: 'Block stats' })).toBeChecked();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('the ride buttons stay put across views, and pedalling while paused asks for Resume', async () => {
  const { context, errors, close } = await openFixture({ width: 1440, height: 900 }, { styled: true });
  try {
    await context.addInitScript(installRideBluetooth);
    await Promise.all(['ride', 'free'].map(async (kind) => {
      const page = await context.newPage();
      await page.goto(`${origin}/?${kind}`);
      const setup = page.getByRole('region', { name: 'Connect your devices' });
      await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await setup.getByText('Live', { exact: false }).waitFor();
      await openRouteStep(page, 'Route');
      await page.getByRole('button', { name: /^Start (free )?ride$/ }).click();
      const controls = page.getByRole('region', { name: 'Ride controls' });
      const button = (name) => controls.getByRole('button', { name, exact: true });
      const view = page.getByRole('button', { name: /^View:/ });
      const header = page.locator('header');
      await button('Pause').waitFor();
      await expect(view).toHaveAccessibleName('View: Ride a course');
      const headerHeight = (await header.boundingBox()).height;
      const places = [];
      for (const name of ['Ride a course', 'Data only', 'YouTube']) {
        if (await view.getAttribute('aria-label') !== `View: ${name}`) {
          await view.click();
          await page.getByRole('menuitemradio', { name }).click();
          await expect(view).toHaveAccessibleName(`View: ${name}`);
        }
        const running = [await button('Pause').boundingBox(), await button('Finish').boundingBox()];
        await button('Pause').click();
        const resume = await button('Resume').boundingBox();
        assert.deepEqual(resume, running[0], `Resume takes the place of Pause, ${kind} ${name}`);
        await expect(controls.getByText('Resume to keep recording', { exact: false })).toBeVisible();
        assert.deepEqual(await button('Resume').boundingBox(), resume, `the message moves nothing, ${kind} ${name}`);
        assert.equal((await header.boundingBox()).height, headerHeight);
        await button('Resume').click();
        await expect(controls.getByText('Resume to keep recording', { exact: false })).toHaveCount(0);
        places.push(running);
      }
      assert.deepEqual(places[1], places[0]);
      assert.deepEqual(places[2], places[0]);
      await page.close();
    }));
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('silent trainer recovery leaves the current ride and heart strap connected', async () => {
  const { context, errors, close } = await openFixture({ width: 1280, height: 800 });
  try {
    const page = await context.newPage();
    await page.clock.install();
    await page.addInitScript(installRideBluetooth, { silentFirstConnection: true });
    await page.goto(`${origin}/?free`);
    await page.clock.pauseAt(new Date(Date.now() + 2000));
    const setup = page.getByRole('region', { name: 'Connect your devices' });
    await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
    await expect(setup.getByText('Pedal to check trainer data.')).toBeVisible();
    await setup.getByRole('button', { name: 'Connect heart rate' }).click();
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start free ride' }).click();
    // The ride waits for the trainer's first watts; a silent trainer offers Reconnect before any time is recorded.
    await expect(page.getByText('Start pedalling. The ride begins when your trainer sends power.')).toBeVisible();
    await page.clock.runFor(11000);
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(0);
    const reconnect = page.getByRole('button', { name: 'Reconnect trainer' });
    await expect(reconnect).toBeVisible();
    await reconnect.click();
    await page.clock.runFor(1000);
    await expect(reconnect).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Tacx Flux \(live\), Heart rate: HRM-Pro/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('with a trainer the ride clock starts at the first watts, or at Start anyway', async () => {
  const { context, errors, close } = await openFixture({ width: 1280, height: 800 });
  try {
    await context.addInitScript(() => { window.Worker = undefined; });
    await context.addInitScript(installRideBluetooth);
    const open = async (url) => {
      const page = await context.newPage();
      await page.clock.install();
      await page.goto(`${origin}/${url}`);
      await page.clock.pauseAt(new Date(Date.now() + 2000));
      await page.evaluate(() => window.setTrainerWatts(0));
      const setup = page.getByRole('region', { name: 'Connect your devices' });
      await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
      await expect(setup.getByRole('button', { name: 'Disconnect trainer / power' })).toBeVisible();
      await page.clock.runFor(1000);
      await expect(setup.getByText('Live, 0 W')).toBeVisible();
      await openRouteStep(page, 'Data');
      await page.getByRole('button', { name: /^Start (free )?ride$/ }).click();
      // Getting on the bike: the trainer talks, but nobody pedals yet.
      await page.clock.runFor(20_000);
      await expect(page.getByRole('button', { name: 'Waiting for power…' })).toBeVisible();
      return { page, setup: page.getByRole('region', { name: 'Choose your route' }), pause: page.getByRole('button', { name: 'Pause', exact: true }) };
    };
    const finishedTime = async (page) => {
      await page.getByRole('button', { name: 'Finish', exact: true }).click();
      await page.getByRole('button', { name: 'Finish and save' }).click();
      return page.getByText('Ride time', { exact: true }).locator('..');
    };
    const [workout, free] = await Promise.all([open('?ride'), open('?free')]);

    await workout.page.evaluate(() => window.setTrainerWatts(180));
    await workout.page.clock.runFor(1000);
    await expect(workout.pause).toBeVisible();
    await workout.page.clock.runFor(3000);
    // Only the pedalled seconds count, none of the twenty spent waiting.
    await expect(await finishedTime(workout.page)).toContainText(/0:0[34]/);

    await free.setup.getByRole('button', { name: 'Start anyway' }).click();
    await expect(free.pause).toBeVisible();
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('steady ERG shortfall offers a manual resend of the same target', async () => {
  const { context, errors, close } = await openFixture({ width: 1280, height: 800 });
  try {
    const page = await context.newPage();
    // Playwright runs the page timer fallback on its simulated clock.
    await page.addInitScript(() => { window.Worker = undefined; });
    await page.addInitScript(installRideBluetooth, { ftmsTrainer: true });
    await page.clock.install();
    await page.goto(`${origin}/?ride&ergPrompt`);
    await page.clock.pauseAt(new Date(Date.now() + 2000));

    const setup = page.getByRole('region', { name: 'Connect your devices' });
    await setup.getByRole('button', { name: 'Connect trainer / power', exact: true }).click();
    await expect(setup.getByRole('button', { name: 'Disconnect trainer / power' })).toBeVisible();
    await page.clock.runFor(1000);
    await expect(setup.getByText('Live, 234 W, 75 rpm')).toBeVisible();
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start ride', exact: true }).click();
    await expect(page.getByRole('button', { name: 'ERG on', exact: true })).toBeVisible();

    const reapply = page.getByRole('button', { name: 'Reapply 265 W', exact: true });
    const writes = () => page.evaluate(() => window.ftmsControlWrites);
    const setTargetPower = [0x05, 0x09, 0x01]; // 265 W, little-endian.
    const initialWrites = [[0x00], [0x07], setTargetPower]; // Request Control, Start, Set Target Power.
    await page.clock.runFor(5000);
    await expect(reapply).toHaveCount(0);
    assert.deepEqual(await writes(), initialWrites);

    await page.clock.runFor(20000);
    await expect(reapply).toBeVisible();
    assert.deepEqual(await writes(), initialWrites);
    await reapply.click();
    await expect(reapply).toHaveCount(0);

    const manualWrites = [...initialWrites, setTargetPower];
    assert.deepEqual(await writes(), manualWrites);
    await page.clock.runFor(25000);
    await expect(reapply).toHaveCount(0);
    assert.deepEqual(await writes(), manualWrites);

    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await page.clock.runFor(25000);
    await expect(reapply).toHaveCount(0);
    await page.keyboard.press('n');
    await page.clock.runFor(25000);
    await expect(page.getByRole('button', { name: /^Reapply/ })).toHaveCount(0);
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('workout detail selects narrow bars directly and with the keyboard without a stepper', async () => {
  const { context, errors, close } = await openFixture({ width: 390, height: 844 }, { styled: true });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}/?profile`);
    const bars = page.getByRole('group', { name: /Workout blocks/ }).getByRole('button');
    await expect(bars).toHaveCount(3);
    await expect(page.getByRole('button')).toHaveCount(3);
    await page.keyboard.press('Tab');
    await expect(bars.first()).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(bars.nth(1)).toBeFocused();
    await expect(bars.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Spin smoothly.')).toBeVisible();
    await bars.last().click();
    await expect(bars.last()).toHaveAttribute('aria-pressed', 'true');
    await expect(bars.nth(1)).toHaveAttribute('tabindex', '-1');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});

test('Workouts sorts from the toolbar and announces filter results without resetting the order', async () => {
  const { context, errors, close } = await openFixture({ width: 320, height: 640 }, { styled: true });
  try {
    const page = await context.newPage();
    await page.goto(`${origin}/?workouts`);
    const toolbar = page.getByRole('search');
    const sort = toolbar.getByRole('button', { name: /^Sort:/ });
    await sort.press('Enter');
    await page.getByRole('menuitem', { name: 'Longest first' }).press('Enter');
    await expect(sort).toHaveText('Longest first');
    await toolbar.getByRole('button', { name: 'Filters', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Filters' });
    await expect(dialog.getByRole('combobox')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /^(Show|Sort)/ })).toHaveCount(0);
    const count = dialog.getByRole('status');
    const clear = dialog.getByRole('button', { name: 'Clear filters' });
    await expect(count).toHaveAttribute('aria-live', 'polite');
    await expect(clear).toBeDisabled();
    const initial = await dialog.boundingBox();
    await dialog.getByText('Over 2 h').click();
    await expect(count).toHaveText('No workouts match');
    await dialog.getByText('Under 45 min').click();
    await expect(count).toHaveText('1 of 2 workouts');
    await clear.click();
    await expect(count).toHaveText('2 of 2 workouts');
    await expect(clear).toBeDisabled();
    assert.deepEqual(await dialog.boundingBox(), initial);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(sort).toHaveText('Longest first');
    assert.equal(new URL(page.url()).searchParams.get('sort'), 'duration-desc');
    assert.deepEqual(errors, []);
  } finally {
    await close();
  }
});
