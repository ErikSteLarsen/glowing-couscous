import { test } from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

const origin = 'http://localhost';

/** Bundles the real interval form with the creator styles and serves it to a bare page. */
async function openForm() {
  const directory = await mkdtemp(join(tmpdir(), 'tempobuilder-creator-'));
  await build({
    entryPoints: ['tests/fixtures/workout-creator.tsx'], bundle: true, outdir: directory, jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  });
  const [script, styles] = await Promise.all([readFile(join(directory, 'workout-creator.js')), readFile(join(directory, 'workout-creator.css'))]);
  const browser = await chromium.launch(process.env.TEMPOBUILDER_CREATOR_BROWSER_CHANNEL ? { channel: process.env.TEMPOBUILDER_CREATOR_BROWSER_CHANNEL } : {});
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await page.route(`${origin}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/fixture.js') return route.fulfill({ body: script, contentType: 'text/javascript' });
    if (pathname === '/fixture.css') return route.fulfill({ body: styles, contentType: 'text/css' });
    return route.fulfill({ body: '<!doctype html><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>', contentType: 'text/html' });
  });
  await page.goto(`${origin}/`);
  return { page, close: async () => { await browser.close(); await rm(directory, { recursive: true, force: true }); } };
}

test('pressing Add set twice after "300 bananas" adds nothing and keeps focus on the invalid power', async () => {
  const { page, close } = await openForm();
  try {
    const work = page.getByRole('textbox', { name: 'Work power', exact: true });
    const add = page.getByRole('button', { name: 'Add set', exact: true });
    await work.fill('300 bananas');
    await add.click();
    await add.click();
    expect(await page.evaluate(() => window.added.length)).toBe(0);
    await expect(work).toHaveAttribute('aria-invalid', 'true');
    await expect(work).toBeFocused();
    await expect(page.getByRole('alert')).toContainText('Kept 120%');
    await work.fill('300 W');
    await add.click();
    expect(await page.evaluate(() => window.added.length)).toBe(1);
  } finally {
    await close();
  }
});
