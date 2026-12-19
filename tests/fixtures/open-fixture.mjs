import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import postcss from 'postcss';
import tailwindcss from '@tailwindcss/postcss';

export const origin = 'http://localhost';

/** The app's own stylesheet, compiled once per test process. */
let stylesheet;
function appStyles() {
  const from = join(process.cwd(), 'app/globals.css');
  stylesheet ??= readFile(from, 'utf8').then((css) => postcss([tailwindcss()]).process(css, { from })).then(({ css }) => css);
  return stylesheet;
}

/**
 * Bundles the real components in tests/fixtures/ui-sdk.tsx and serves them to a fresh browser context.
 * `styled` adds the app's stylesheet, for tests that depend on layout.
 */
export async function openFixture(viewport, { styled = false } = {}) {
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
    } }] });
    const fixture = await readFile(join(directory, 'fixture.js'));
    const css = styled ? await appStyles() : null;
    const body = '<div id="root"></div><script src="/fixture.js"></script>';
    const html = styled ? `<!doctype html><link rel="stylesheet" href="/app.css">${body}` : body;
    browser = await chromium.launch({ headless: true });
    const errors = [];
    /** Another browser profile on the same machine: its own storage, as a second device would have. */
    const newContext = async (options = { viewport }) => {
      const context = await browser.newContext(options);
      await context.route(`${origin}/**`, async (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/nordic-motes.png') await route.fulfill({ path: 'public/nordic-motes.png' });
        else if (pathname === '/fixture.js') await route.fulfill({ body: fixture, contentType: 'text/javascript' });
        else if (pathname === '/app.css') await route.fulfill({ body: css ?? '', contentType: 'text/css' });
        else await route.fulfill({ body: html, contentType: 'text/html' });
      });
      context.setDefaultTimeout(7500);
      context.on('page', (opened) => opened.on('pageerror', (error) => errors.push(error.message)));
      return context;
    };
    const context = await newContext();
    return { context, errors, close, newContext };
  } catch (error) {
    await close();
    throw error;
  }
}

