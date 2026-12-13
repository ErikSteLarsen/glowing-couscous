// Shared helpers for the browser scripts (sim:ride, sim:strava-flow). Development only.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';

export function parseCommon(extra = {}) {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((arg) => arg !== '--'),
    options: {
      base: { type: 'string', default: 'http://localhost:3317' },
      email: { type: 'string', default: process.env.SIM_EMAIL ?? 'mara@demo.local' },
      password: { type: 'string', default: process.env.SIM_PASSWORD ?? 'demo1234' },
      out: { type: 'string', default: './sim-out' },
      headed: { type: 'boolean', default: false },
      channel: { type: 'string', default: '' },
      ...extra,
    },
  });
  const url = new URL(values.base);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('Refusing to drive anything but a local dev server (http://localhost or http://127.0.0.1).');
  }
  mkdirSync(values.out, { recursive: true });
  return values;
}

export async function launch({ headed, channel }, viewport = { width: 1280, height: 860 }, contextOptions = {}) {
  let browser;
  const options = { headless: !headed };
  // Prefer the installed Chrome (the real Web Bluetooth browser); fall back to bundled Chromium.
  for (const candidate of channel ? [channel] : ['chrome', '']) {
    try {
      browser = await chromium.launch(candidate ? { ...options, channel: candidate } : options);
      break;
    } catch { /* try the next */ }
  }
  if (!browser) throw new Error('No browser could be launched.');
  const context = await browser.newContext({ viewport, ...contextOptions });
  const page = await context.newPage();
  return { browser, context, page };
}

export async function signIn(page, { base, email, password }) {
  await page.goto(new URL('/login?sim=1', base).href, { waitUntil: 'networkidle' });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL((location) => location.pathname.startsWith('/athlete'), { timeout: 60_000 });
  await page.waitForFunction(() => typeof window.__tempoSim === 'object', null, { timeout: 15_000 });
}

export class Report {
  constructor(title) { this.title = title; this.lines = []; this.checks = []; this.started = new Date(); }
  section(name) { this.lines.push('', `== ${name} ==`); console.log(`\n== ${name} ==`); }
  note(text) { this.lines.push(`   ${text}`); console.log(`   ${text}`); }
  check(name, ok, detail = '') {
    this.checks.push({ name, ok: Boolean(ok), detail });
    const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`;
    this.lines.push(line);
    console.log(line);
    return ok;
  }
  get failed() { return this.checks.filter((check) => !check.ok); }
  finish(out, file) {
    const summary = `${this.checks.length - this.failed.length}/${this.checks.length} checks passed`;
    const text = [`${this.title}`, `Started ${this.started.toISOString()}`, ...this.lines, '', summary, ''].join('\n');
    writeFileSync(join(out, `${file}.txt`), text);
    writeFileSync(join(out, `${file}.json`), JSON.stringify({ title: this.title, summary, checks: this.checks }, null, 2));
    console.log(`\n${summary}. Report: ${join(out, `${file}.txt`)}`);
    return this.failed.length === 0 ? 0 : 1;
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const simState = (page) => page.evaluate(() => window.__tempoSim.state());
export const simLog = (page) => page.evaluate(() => window.__tempoSim.log());
export const bodyText = async (page) => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
export const screenshot = (page, out, name) => page.screenshot({ path: join(out, `${name}.png`), style: 'nextjs-portal { display: none }' });

/** Pairs devices through the app's own Connect buttons and waits for each to show as connected. */
export async function connectDevices(page, roles = ['trainer / power']) {
  for (const role of roles) {
    await page.getByRole('button', { name: `Connect ${role}` }).click();
    await page.getByRole('button', { name: `Disconnect ${role}` }).waitFor({ timeout: 15_000 });
  }
}

export async function finishAndSave(page) {
  const direct = page.getByRole('button', { name: 'Finish and save' });
  if (!(await direct.isVisible().catch(() => false))) await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await direct.click();
  // Finishing saves by itself when the account is online; the button is only there to retry.
  const manual = page.getByRole('button', { name: 'Save to TempoBuilder' });
  if (await manual.isVisible().catch(() => false)) await manual.click();
  await page.getByText(/Saved as|Saved and added/).first().waitFor({ timeout: 30_000 });
}
