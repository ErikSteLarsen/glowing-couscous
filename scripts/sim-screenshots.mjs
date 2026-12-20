#!/usr/bin/env node
// Screenshots of the simulator panel at phone and desktop widths in light and dark, on the ride screen.
// Usage: pnpm exec node scripts/sim-screenshots.mjs --out ./shots
import { openRouteStep } from './ride-setup.mjs';
import { connectDevices, launch, parseCommon, screenshot, signIn, sleep } from './sim-common.mjs';

const args = parseCommon();
for (const [width, height, label] of [[390, 844, '390'], [1280, 860, '1280']]) {
  for (const theme of ['light', 'dark']) {
    const { browser, context, page } = await launch(args, { width, height }, width < 500 ? { isMobile: true, hasTouch: true } : {});
    await context.addInitScript((value) => { try { localStorage.setItem('tempo-theme', value); localStorage.removeItem('tempo-dev-sim-panel'); } catch { /* ignore */ } }, theme);
    await signIn(page, args);
    await page.goto(new URL('/athlete/ride/free?sim=1', args.base).href, { waitUntil: 'networkidle' });
    await sleep(800);
    await connectDevices(page, ['trainer / power', 'heart rate']);
    await openRouteStep(page, 'Data');
    await page.getByRole('button', { name: 'Start free ride' }).click();
    await page.getByRole('button', { name: 'Pause' }).waitFor();
    await sleep(6000);
    await screenshot(page, args.out, `panel-${label}-${theme}-collapsed`);
    await page.getByRole('button', { name: 'Open device simulator' }).click();
    await sleep(600);
    await screenshot(page, args.out, `panel-${label}-${theme}-open`);
    await page.evaluate(() => window.__tempoSim.fault('takeControl'));
    await browser.close();
  }
}
