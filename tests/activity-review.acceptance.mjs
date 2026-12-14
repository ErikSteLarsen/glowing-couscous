import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { chromium, expect } from '@playwright/test';

test('recorded activity chart supports precise navigation, touch and retry', async (t) => {
  const { outputFiles } = await build({
    stdin: { loader: 'tsx', resolveDir: process.cwd(), contents: `
      import { createRoot } from 'react-dom/client';
      import { RecordedActivityReview } from './components/RecordedActivityReview';
      const durationSec = Number(location.search.slice(1));
      const segment = { kind: 'workout', sessionId: 7, title: 'Workout'.repeat(28),
        planSignature: '', startSec: 0, endSec: durationSec, blocks: [{ startSec: 0, endSec: durationSec }] };
      createRoot(document.getElementById('root')).render(
        <RecordedActivityReview activityId={7} durationSec={durationSec} ftpWatts={250}
          execution={{segments: [segment]}} overview={null} focusId={7} tss="12 TSS" />
      );
    ` },
    bundle: true, write: false, jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
  });
  const from = resolve('app/globals.css');
  const { css } = await postcss([tailwind()]).process(await readFile(from, 'utf8'), { from });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 360, height: 800 }, hasTouch: true });
  let duration = 7200;
  let failNext = false;
  await page.route('http://localhost/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/script.js') return route.fulfill({ body: outputFiles[0].text, contentType: 'text/javascript' });
    if (pathname === '/styles.css') return route.fulfill({ body: css, contentType: 'text/css' });
    if (pathname === '/api/activity-imports/7') {
      if (failNext) {
        failNext = false;
        return route.fulfill({ status: 503, json: { error: 'Recording temporarily unavailable.' } });
      }
      const points = Array.from({ length: duration }, (_, elapsedSec) => ({
        elapsedSec, powerWatts: 180 + elapsedSec % 100, heartRateBpm: 145, cadenceRpm: 80,
        elevationMeters: elapsedSec / 10, speedMetersPerSecond: 9,
      }));
      return route.fulfill({ json: { telemetry: { points, distanceMeters: null, elevationGainMeters: null } } });
    }
    return route.fulfill({ body: '<!doctype html><link rel="stylesheet" href="/styles.css"><div id="root" class="p-4 [overflow-wrap:anywhere]"></div><script src="/script.js"></script>', contentType: 'text/html' });
  });
  await page.goto(`http://localhost/?${duration}`);
  const chart = page.getByRole('group', { name: 'Recorded data over time' });
  await chart.focus({ timeout: 5000 });
  // Benchmark synchronous React updates, excluding paint. Do not gate CI on machine speed.
  const samples = await chart.evaluate(async (element) => {
    const timings = [];
    for (let i = 0; i < 110; i++) {
      const start = performance.now();
      element.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: i % 2 ? 'End' : 'Home' }));
      await Promise.resolve();
      if (i >= 10) timings.push(performance.now() - start);
    }
    return timings.sort((a, b) => a - b);
  });
  t.diagnostic(`Two-hour ride, five traces, 100 cursor updates, median ${samples[50].toFixed(2)} ms, p95 ${samples[94].toFixed(2)} ms`);

  const announcement = chart.locator('[aria-live="polite"]');
  await expect(announcement).toContainText('1:59:50');
  await chart.press('Home');
  await chart.press('Shift+ArrowRight');
  await expect(announcement).toContainText('1:00');
  await chart.press('Escape');
  await expect(announcement).toBeEmpty();

  duration = 18;
  failNext = true;
  await page.goto(`http://localhost/?${duration}`);
  await expect(page.getByRole('alert')).toHaveText('Recording temporarily unavailable.');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('heading', { name: 'What you rode' })).toBeFocused();
  await expect(chart).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(chart).toHaveAccessibleDescription(/one reading at a time/);
  await page.keyboard.press('Tab');
  await expect(chart).toBeFocused();
  await chart.press('ArrowRight');
  await expect(announcement).toContainText('0:00');
  await chart.press('ArrowRight');
  await expect(announcement).toContainText('0:01');
  await expect(announcement).toContainText('Power 181 W');
  await chart.press('End');
  await expect(announcement).toContainText('0:17');
  await chart.press('ArrowLeft');
  await expect(announcement).toContainText('0:16');
  await chart.press('Escape');
  await expect(page.getByText(/Tap, drag, hover/)).toBeVisible();
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const box = await chart.boundingBox();
    for (const fraction of [0.01, 0.49, 0.99]) {
      await chart.tap({ position: { x: 44 + (box.width - 44) * fraction, y: 65 } });
      await expect(chart.getByText(/^0:\d\d, Workout/)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  }
});
