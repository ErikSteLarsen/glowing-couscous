#!/usr/bin/env node
// Connects Strava through the setup page, uploads a simulated ride from Activities and checks what the
// Strava simulator received. Needs `pnpm sim:strava` running, and the dev server started with
// STRAVA_OAUTH_BASE_URL / STRAVA_API_BASE_URL pointing at it (docs/SIMULATORS.md).
// Usage: pnpm sim:strava-flow -- --base http://localhost:3317 --strava http://127.0.0.1:5175 --out ./sim-out
import { openRouteStep } from './ride-setup.mjs';
import {
  bodyText, connectDevices, finishAndSave, launch, parseCommon, Report, screenshot, signIn, sleep,
} from './sim-common.mjs';

const args = parseCommon({ strava: { type: 'string', default: 'http://127.0.0.1:5175' } });
const report = new Report('TempoBuilder with the Strava simulator');
const sim = async (path, init) => (await fetch(new URL(path, args.strava), init)).json();
const fault = (name, extra = {}) => sim('/__sim/fault', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, ...extra }) });

const { browser, page } = await launch(args);
try {
  await sim('/__sim/state').catch(() => { throw new Error(`The Strava simulator is not running at ${args.strava}. Start it with pnpm sim:strava.`); });
  await fault('reset');
  await fault('clear');
  await signIn(page, args);
  await fetch(new URL('/api/strava/connection', args.base), { method: 'DELETE' }).catch(() => undefined);
  await page.request.delete(new URL('/api/strava/connection', args.base).href);

  report.section('Record a short ride');
  await page.evaluate(() => window.__tempoSim.reset());
  await page.goto(new URL('/athlete/ride/free?sim=1', args.base).href, { waitUntil: 'networkidle' });
  await connectDevices(page, ['trainer / power', 'heart rate', 'cadence']);
  await openRouteStep(page, 'Data');
  await page.getByRole('button', { name: 'Start free ride' }).click();
  await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15_000 });
  await sleep(25_000);
  await finishAndSave(page);
  report.check('the ride saved', true);

  report.section('Connect Strava from the setup page');
  await page.goto(new URL('/athlete/setup/strava', args.base).href, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Connect with Strava' }).click();
  await page.waitForURL(/\/oauth\/authorize/, { timeout: 20_000 });
  report.check('the app sent the browser to the simulated Strava', page.url().startsWith(args.strava) || page.url().includes('127.0.0.1:5175'), page.url().split('?')[0]);
  const authorizeQuery = new URL(page.url()).searchParams;
  report.check('the request asks only for activity:write with a state value', authorizeQuery.get('scope') === 'activity:write' && (authorizeQuery.get('state') ?? '').length > 20, `scope=${authorizeQuery.get('scope')}`);
  await screenshot(page, args.out, 'strava-1-authorize');
  await page.getByRole('button', { name: 'Authorize' }).click();
  await page.waitForURL((url) => url.origin === new URL(args.base).origin, { timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  const afterConnect = await bodyText(page);
  report.check('the app came back connected', /strava=connected/.test(page.url()) || /connected/i.test(afterConnect), page.url().replace(args.base, ''));
  await screenshot(page, args.out, 'strava-2-connected');
  let state = await sim('/__sim/state');
  report.check('the simulator issued a token pair', state.connectedTokens === 1);

  report.section('Upload from Activities');
  await page.goto(new URL('/athlete/activity', args.base).href, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: /Free ride/ }).first().click();
  await page.waitForURL(/\/athlete\/session\/\d+/);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Post to Strava|Upload to Strava/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  await screenshot(page, args.out, 'strava-3-dialog');
  await dialog.getByRole('button', { name: 'Post to Strava' }).click();
  const processing = await dialog.getByText(/Uploading to Strava|Posting/).first().waitFor({ timeout: 10_000 }).then(() => true, () => false);
  report.check('the dialog showed the upload processing', processing);
  await screenshot(page, args.out, 'strava-4-processing');
  const posted = await dialog.getByText('Your activity is on Strava.').waitFor({ timeout: 45_000 }).then(() => true, () => false);
  report.check('Processing turned into On Strava', posted);
  await screenshot(page, args.out, 'strava-5-posted');

  report.section('What Strava received');
  state = await sim('/__sim/state');
  const upload = state.uploads.at(-1);
  report.check('one upload reached the simulator', state.uploads.length === 1, `${state.uploads.length}`);
  report.check('Strava finished processing it into an activity', Boolean(upload?.activity_id) && !upload.error, upload?.status);
  report.check('it is a TCX file with the ride title and a description', upload?.dataType === 'tcx' && /\.tcx$/.test(upload.filename) && upload.name.length > 0, `${upload?.filename}, "${upload?.name}"`);
  report.check('the TCX parses and carries samples', upload?.file?.valid && upload.file.trackpoints >= 20, `${upload?.file?.trackpoints} trackpoints, ${upload?.bytes} bytes`);
  report.check('the samples include power, heart rate and cadence', upload?.file?.hasPower && upload.file.hasHeartRate && upload.file.hasCadence);
  const file = await (await fetch(new URL(`/__sim/uploads/${upload?.id}/file`, args.strava))).text();
  report.check('the stored file is the TCX document', file.startsWith('<?xml') && file.includes('<TrainingCenterDatabase'));

  report.section('Disconnect');
  const response = await page.request.delete(new URL('/api/strava/connection', args.base).href);
  const result = await response.json();
  state = await sim('/__sim/state');
  report.check('disconnecting revoked the tokens at Strava', response.ok() && result.providerRevoked === true && state.connectedTokens === 0, JSON.stringify(result));
} catch (error) {
  report.check('the flow ran to the end', false, String(error.message).split('\n')[0]);
  await screenshot(page, args.out, 'strava-failure').catch(() => undefined);
} finally {
  await browser.close();
}
process.exit(report.finish(args.out, 'sim-strava-flow-report'));
