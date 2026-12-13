import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';

const origin = process.env.TEMPOBUILDER_CREATOR_ACCEPTANCE_URL;
const credentials = {
  email: process.env.TEMPOBUILDER_CREATOR_ACCEPTANCE_EMAIL,
  password: process.env.TEMPOBUILDER_CREATOR_ACCEPTANCE_PASSWORD,
};

const button = (page, name) => page.getByRole('button', { name, exact: true });

test('the phone sheet keeps Rest and Free ride tappable when status and keyboard are visible', {
  skip: !origin || !credentials.email || !credentials.password,
}, async () => {
  const url = new URL(origin);
  assert.ok(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname));
  const browser = await chromium.launch(process.env.TEMPOBUILDER_CREATOR_BROWSER_CHANNEL
    ? { channel: process.env.TEMPOBUILDER_CREATOR_BROWSER_CHANNEL } : {});
  try {
    const context = await browser.newContext({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto(new URL('/login', url).href, { waitUntil: 'networkidle' });
    await page.getByLabel('Email', { exact: true }).fill(credentials.email);
    await page.getByLabel('Password', { exact: true }).fill(credentials.password);
    await button(page, 'Sign in').click();
    await page.waitForURL((location) => location.pathname === '/athlete');

    for (const [width, height, inset] of [[390, 844, 300], [360, 740, 280]]) {
      await page.setViewportSize({ width, height });
      await page.goto(new URL('/athlete/workouts?tab=mine', url).href, { waitUntil: 'networkidle' });
      await button(page, 'New workout').click();
      await button(page, 'Start empty').click();
      await button(page, '+ Warm-up').click();
      const row = page.getByRole('treeitem', { name: /^Warm-up,/ });
      await row.click();
      const sheet = page.getByRole('dialog', { name: 'Warm-up' });
      await sheet.locator('summary').click();
      const cue = sheet.getByRole('textbox', { name: 'Ride cue' });
      await cue.fill('Stay seated');
      await cue.press('Enter');
      const undo = button(sheet, 'Undo: add ride cue');
      await expect(undo).toBeVisible();
      const controls = [button(sheet, 'Rest'), button(sheet, 'Free ride')];

      async function assertControlHitAreas() {
        for (const control of controls) {
          await control.scrollIntoViewIfNeeded();
          assert.ok(await control.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
            return box.width >= 44 && box.height >= 44 && element.contains(hit);
          }));
          const box = await control.boundingBox();
          // The toast row sits below the form, never over it; it collapses while the keyboard is open.
          const status = await undo.isVisible() ? await undo.boundingBox() : null;
          if (status) assert.ok(box.y + box.height <= status.y + 1);
        }
      }

      await assertControlHitAreas();
      await button(sheet, 'Done').click();
      await row.click();
      assert.equal(await page.getByRole('dialog').locator('.creator-toast').count(), 0, 'a toast from before the sheet opened is not shown in it');
      await expect(cue).toBeVisible();
      if (process.env.TEMPOBUILDER_CREATOR_SCREENSHOTS) {
        await page.screenshot({
          path: `${process.env.TEMPOBUILDER_CREATOR_SCREENSHOTS}/sheet-keyboard-closed-${width}.png`,
          style: 'nextjs-portal { display: none }',
        });
      }
      // Headless Chromium has no system keyboard. Simulate its visual viewport resize
      // while the input stays focused, without resizing the layout viewport.
      await cue.focus();
      await page.evaluate((inset) => {
        const viewport = window.visualViewport;
        const height = viewport.height;
        Object.defineProperty(viewport, 'height', { configurable: true, get: () => height - inset });
        viewport.dispatchEvent(new Event('resize'));
      }, inset);
      await expect.poll(async () => (await sheet.boundingBox()).y + (await sheet.boundingBox()).height).toBeLessThanOrEqual(height - inset + 2);
      await assertControlHitAreas();
      if (process.env.TEMPOBUILDER_CREATOR_SCREENSHOTS) {
        await page.screenshot({
          path: `${process.env.TEMPOBUILDER_CREATOR_SCREENSHOTS}/sheet-keyboard-${width}.png`,
          style: 'nextjs-portal { display: none }',
        });
      }
      assert.equal(await undo.isVisible(), false, 'the reserved status row collapses while the keyboard is open');
      await controls[1].click();
      await expect(button(page.getByRole('dialog', { name: 'Free ride' }), 'Free ride')).toHaveAttribute('aria-pressed', 'true');
    }
  } finally {
    await browser.close();
  }
});
