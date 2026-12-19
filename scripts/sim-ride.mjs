#!/usr/bin/env node
// Drives a real ride in a headless browser against a running dev server with the device simulator:
//   1. a free ride with cadence changes, saved and found in Activities;
//   2. a compressed workout in ERG (steady, ramp up, ramp down, free ride, resistance, cadence + cue);
//   3. a trainer disconnect in the middle of a ride.
// Usage: pnpm sim:ride -- --base http://localhost:3317 --out ./sim-out
// Development only. Opt-in: not part of `pnpm test`. Exits non-zero when a check fails.
import {
  bodyText, connectDevices, finishAndSave, launch, parseCommon, Report, screenshot, signIn, simLog, simState, sleep,
} from './sim-common.mjs';

const args = parseCommon();
const report = new Report('TempoBuilder simulated rides');
const step = (type, duration, start, end, extra = {}) => ({ kind: 'step', type, duration, start, end: end ?? start, ...extra });

/** Seconds are relative to the first ERG command; every item is one ride block. */
const WORKOUT = [
  { name: 'steady', from: 0, to: 20, items: [step('steady', 20, 60, 60, { cue: 'Settle in' })] },
  { name: 'ramp up 30-70 %', from: 20, to: 40, items: [step('ramp', 20, 30, 70)] },
  { name: 'ramp down 70-30 %', from: 40, to: 60, items: [step('ramp', 20, 70, 30)] },
  { name: 'free ride', from: 60, to: 75, items: [step('free', 15, 0, 0, { mode: 'free', cue: 'Free ride now' })] },
  { name: 'resistance', from: 75, to: 90, items: [step('steady', 15, 50, 50, { mode: 'resistance', cue: 'Gears do the work' })] },
  { name: 'cadence + cue', from: 90, to: 110, items: [step('steady', 20, 80, 80, { cadence: 95, cue: 'Spin up smooth' })] },
];
const averagePower = /Avg power\s+(?:Z\d\s*)?(\d+)\s*W/i;

const requests = (log) => log.filter((entry) => entry.kind === 'request');
const watts = (entry) => Number(/ (\d+) W$/.exec(entry.text)?.[1]);
const shownNumber = (text, pattern) => { const match = pattern.exec(text); return match ? Number(match[1]) : null; };

async function saveAndVerifyActivity(page, label) {
  await finishAndSave(page);
  const done = await bodyText(page);
  const avgPower = shownNumber(done, averagePower);
  const avgHeart = shownNumber(done, /AVG HR\s+(\d+)/i);
  const avgCadence = shownNumber(done, /AVG CADENCE\s+(\d+)/i);
  report.check(`${label}: the ride saved`, true, done.match(/Saved as “[^”]+”|Saved and added[^.]*/)?.[0]);
  report.check(`${label}: the ride summary has power, heart rate and cadence`, avgPower !== null && avgHeart !== null && avgCadence !== null, `${avgPower} W, ${avgHeart} bpm, ${avgCadence} rpm`);
  await screenshot(page, args.out, `${label.replace(/\W+/g, '-')}-saved`);
  const review = page.getByRole('link', { name: 'Open saved ride' });
  const savedPath = new URL(await review.getAttribute('href'), args.base).pathname;
  await review.click();
  await page.waitForURL(/\/athlete\/session\/\d+/);
  await page.getByText(/Avg power/i).first().waitFor({ timeout: 20_000 }).catch(() => undefined);
  const saved = await bodyText(page);
  const savedPower = shownNumber(saved, averagePower);
  const savedHeart = shownNumber(saved, /Heart rate\s*(\d+)\s*bpm/i);
  const savedCadence = shownNumber(saved, /Cadence\s*(\d+)\s*rpm/i);
  report.check(`${label}: the saved ride has the same average power`, savedPower !== null && avgPower !== null && Math.abs(savedPower - avgPower) <= 1, `${savedPower} W saved, ${avgPower} W shown`);
  report.check(`${label}: the saved ride has heart rate and cadence`, savedHeart !== null && savedCadence !== null, `${savedHeart} bpm, ${savedCadence} rpm`);
  await screenshot(page, args.out, `${label.replace(/\W+/g, '-')}-activity`);
  await page.goto(new URL('/athlete/activity', args.base).href, { waitUntil: 'networkidle' });
  const card = page.getByRole('listitem').filter({ has: page.locator(`a[href^="${savedPath}?"]`) }).last();
  const cardPower = shownNumber(await card.innerText(), /Average power\s*(?:Z\d\s*)?(\d+)\s*W/i);
  report.check(`${label}: it appears in Activities with power`, avgPower !== null && cardPower === avgPower, `${cardPower} W`);
}

async function freeRide(page) {
  report.section('1. Free ride with cadence changes');
  await page.evaluate(() => window.__tempoSim.reset());
  await page.goto(new URL('/athlete/ride/free?sim=1', args.base).href, { waitUntil: 'networkidle' });
  await connectDevices(page, ['trainer / power', 'heart rate', 'cadence']);
  await screenshot(page, args.out, 'free-1-paired');
  const devices = await simState(page);
  report.check('trainer, strap and cadence sensor all connected', devices.connected.trainer && devices.connected.hrm && devices.connected.cadence);
  await page.getByRole('button', { name: 'Start free ride' }).click();
  await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15_000 });

  const samples = [];
  const plan = [[0, 90], [12, 70], [22, 105], [32, 80]];
  const started = Date.now();
  while (Date.now() - started < 40_000) {
    const elapsed = (Date.now() - started) / 1000;
    for (const [at, rpm] of plan) if (elapsed >= at && !samples.some((s) => s.set === rpm)) { await page.evaluate((value) => window.__tempoSim.setCadence(value), rpm); samples.push({ set: rpm }); }
    await sleep(500);
  }
  const text = await bodyText(page);
  await screenshot(page, args.out, 'free-2-riding');
  const log = await simLog(page);
  const first = requests(log)[0];
  report.check('control was requested first (op 0x00)', first?.hex === '00', first?.hex);
  report.check('every control point response was Success', log.filter((e) => e.kind === 'response').every((e) => e.result === 'Success'));
  const state = await simState(page);
  const power = shownNumber(text, /Live power \(3 s\)\s+(?:Z\d\s*)?(\d+)\s*W/i);
  const heart = shownNumber(text, /Heart rate\s+(\d+)\s*bpm/i);
  const cadence = shownNumber(text, /Cadence\s+(\d+)\s*rpm/i);
  report.check('live power, heart rate and cadence are on screen', power !== null && heart !== null && cadence !== null, `${power} W, ${heart} bpm, ${cadence} rpm`);
  report.check('displayed cadence follows the rider (80 rpm set)', cadence !== null && Math.abs(cadence - state.cadenceRpm) <= 6, `shown ${cadence}, sim ${state.cadenceRpm}`);
  report.check('the displayed power matches what the trainer delivers', power !== null && Math.abs(power - state.powerWatts) <= 25, `shown ${power}, sim ${state.powerWatts}`);
  await saveAndVerifyActivity(page, 'free ride');
}

async function workoutRide(page) {
  report.section('2. Compressed workout in ERG');
  await page.evaluate(() => window.__tempoSim.reset());
  const created = await page.request.post(new URL('/api/athlete/workouts', args.base).href, {
    data: { title: 'SIM compressed workout', summary: '', structureJson: JSON.stringify({ version: 1, items: WORKOUT.flatMap((part) => part.items) }) },
  });
  const { sessionId } = await created.json();
  report.check('the seeded workout was created', created.status() === 201 && sessionId > 0, `session ${sessionId}`);
  await page.goto(new URL(`/athlete/workouts/${sessionId}`, args.base).href, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Ride now/ }).first().click();
  await page.getByRole('button', { name: /Ride in this browser/ }).click();
  await page.waitForURL(/\/athlete\/ride\/\d+/);
  await connectDevices(page, ['trainer / power', 'heart rate']);
  const ftp = shownNumber(await bodyText(page), /FTP\s+(\d+)\s*W/i);
  if (!ftp) throw new Error('The workout needs a rider with FTP set.');
  await page.evaluate(() => window.__tempoSim.clearLog());
  await page.getByRole('button', { name: /^Start/ }).first().click();

  const seen = new Map();
  const watch = [
    ['Settle in', 1, 17], ['Free ride now', 62, 73], ['Gears do the work', 77, 88], ['Spin up smooth', 92, 108],
  ];
  const t0 = Date.now();
  let shotsTaken = 0;
  while (Date.now() - t0 < 118_000) {
    const elapsed = (Date.now() - t0) / 1000;
    const text = await bodyText(page);
    for (const [cue, from, to] of watch) if (elapsed >= from && elapsed <= to && text.includes(cue) && !seen.has(cue)) seen.set(cue, elapsed);
    if (elapsed >= 95 && !seen.has('cadence target') && /95 rpm/.test(text) && /target 95/.test(text)) seen.set('cadence target', elapsed);
    if (elapsed > [8, 30, 50, 68, 82, 98][shotsTaken] && shotsTaken < 6) { await screenshot(page, args.out, `workout-${String(shotsTaken + 1)}`); shotsTaken += 1; }
    await sleep(400);
  }
  const log = await simLog(page);
  const asked = requests(log);
  report.check('control was requested first, then start', asked[0]?.hex === '00' && asked[1]?.hex === '07', `${asked[0]?.hex}, ${asked[1]?.hex}`);
  report.check('every control point response was Success', log.filter((e) => e.kind === 'response').every((e) => e.result === 'Success'));

  const ergs = asked.filter((entry) => entry.name === 'Set Target Power');
  const start = ergs[0]?.at;
  const rel = (entry) => (entry.at - start) / 1000;
  const expectedAt = (seconds) => {
    if (seconds < 20) return 0.6 * ftp;
    if (seconds < 40) return (0.3 + 0.4 * (seconds - 20) / 20) * ftp;
    if (seconds < 60) return (0.7 - 0.4 * (seconds - 40) / 20) * ftp;
    return seconds >= 90 && seconds < 110 ? 0.8 * ftp : null;
  };
  report.check('the first target is 60% of FTP', ergs[0] && watts(ergs[0]) === Math.round(0.6 * ftp), `${ergs[0]?.text}`);
  // Command times jitter by about a second at block boundaries, so a value may match the plan just before or after it.
  const nearPlan = (entry) => [-1.5, 0, 1.5].some((shift) => {
    const expected = expectedAt(rel(entry) + shift);
    return expected !== null && Math.abs(watts(entry) - expected) <= 12;
  });
  const tracked = ergs.filter((entry) => rel(entry) < 59 || (rel(entry) > 85 && rel(entry) < 110));
  const off = tracked.filter((entry) => !nearPlan(entry));
  // The trainer receives a new target at each block start, then only for changes of at least 5 W.
  // At 245 W FTP the two 20-second ramps each issue 18 commands, not 20.
  const low = Math.round(0.3 * ftp);
  const high = Math.round(0.7 * ftp);
  function rampTargets(start, end) {
    const targets = [start];
    for (let second = 1; second < 20; second++) {
      const target = Math.round(start + (end - start) * (second / 20));
      if (Math.abs(target - targets.at(-1)) >= 5) targets.push(target);
    }
    return targets;
  }
  const expectedUp = rampTargets(low, high);
  const expectedDown = rampTargets(high, low);
  const expectedCount = 2 + expectedUp.length + expectedDown.length;
  report.check('target power followed the plan within tolerance', tracked.length >= expectedCount && off.length === 0, `${tracked.length} commands, ${off.length} off plan${off[0] ? ` (${off[0].text} at ${rel(off[0]).toFixed(1)}s)` : ''}`);
  const values = ergs.map(watts);
  const upStart = values.indexOf(low);
  const peak = values.indexOf(high, upStart + 1);
  const up = values.slice(upStart, peak);
  const down = values.slice(peak, -1);
  const steps = (list) => list.slice(1).map((value, index) => value - list[index]);
  report.check('the ramp up steps smoothly upward', up.length >= expectedUp.length && up.at(-1) === expectedUp.at(-1) && steps(up).every((d) => d >= 0 && d <= 10), `${up.length} commands, ${up[0]}→${up.at(-1)} W`);
  report.check('the reverse ramp steps smoothly downward', down.length >= expectedDown.length && down.at(-1) === expectedDown.at(-1) && steps(down).every((d) => d <= 0 && d >= -10), `${down.length} commands, ${down[0]}→${down.at(-1)} W`);
  const freeCommand = asked.find((entry) => entry.name.startsWith('Set Indoor Bike Simulation') && rel(entry) > 55 && rel(entry) < 66);
  report.check('the free-ride step released ERG with a flat simulation command', Boolean(freeCommand) && freeCommand.hex.startsWith('11 00 00 00 00'), freeCommand?.hex);
  report.check('no ERG target was sent during the free-ride step', !ergs.some((entry) => rel(entry) > 63 && rel(entry) < 74));
  const resistance = asked.find((entry) => entry.name === 'Set Target Resistance Level');
  const level = Number(resistance?.hex.split(' ')[1] && parseInt(resistance.hex.split(' ')[1], 16));
  report.check('the resistance step sent op 0x04 with a valid UINT8', Boolean(resistance) && resistance.hex.split(' ').length === 2 && level >= 0 && level <= 200 && rel(resistance) > 70 && rel(resistance) < 80, resistance?.hex);
  const afterResistance = log.find((entry) => entry.kind === 'response' && entry.name === 'Set Target Resistance Level');
  report.check('the trainer accepted the resistance target', afterResistance?.result === 'Success');
  const finalErg = ergs.at(-1);
  report.check('the cadence step went back to ERG at 80% of FTP', finalErg && watts(finalErg) === Math.round(0.8 * ftp) && rel(finalErg) > 86 && rel(finalErg) < 96, finalErg?.text);
  for (const [cue, from, to] of watch) report.check(`cue "${cue}" was on screen between ${from}s and ${to}s`, seen.has(cue), seen.has(cue) ? `at ${seen.get(cue).toFixed(0)}s` : 'never');
  report.check('the 95 rpm cadence target was shown with the live cadence', seen.has('cadence target'), seen.has('cadence target') ? `at ${seen.get('cadence target').toFixed(0)}s` : 'never');
  const end = await simState(page);
  report.check('after the workout the trainer is back in free ride', end.mode === 'sim' && end.targetPowerWatts === null, end.mode);
  report.check('the workout reported itself finished', /Workout finished/.test(await bodyText(page)));
  await saveAndVerifyActivity(page, 'workout');
}

async function disconnectRide(page) {
  report.section('3. Trainer drops mid-ride');
  await page.evaluate(() => window.__tempoSim.reset());
  await page.goto(new URL('/athlete/ride/free?sim=1', args.base).href, { waitUntil: 'networkidle' });
  await connectDevices(page, ['trainer / power']);
  await page.evaluate(() => window.__tempoSim.clearLog());
  await page.getByRole('button', { name: 'Start free ride' }).click();
  await page.getByRole('button', { name: 'Pause' }).waitFor({ timeout: 15_000 });
  await page.getByRole('button', { name: 'Trainer mode: No ERG' }).click();
  await page.getByRole('menuitemradio', { name: 'ERG', exact: true }).click();
  const target = shownNumber(await page.getByRole('group', { name: 'ERG power' }).innerText(), /(\d+)\s*W/);
  await sleep(8000);
  report.check('the selected ERG target reached the trainer', target > 0 && (await simState(page)).targetPowerWatts === target, `${target} W`);
  const elapsedOf = async () => {
    const match = /Elapsed\s+(\d+):(\d{2})/i.exec(await bodyText(page));
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const before = await elapsedOf();
  await page.evaluate(() => window.__tempoSim.clearLog());
  await page.evaluate(() => window.__tempoSim.fault('disconnect', { device: 'trainer', reconnectAfterSec: 4 }));
  let sawReconnecting = false;
  const lostAt = Date.now();
  while (Date.now() - lostAt < 6000 && !sawReconnecting) { sawReconnecting = /reconnecting|connection lost/i.test(await bodyText(page)); await sleep(250); }
  await screenshot(page, args.out, 'drop-1-reconnecting');
  report.check('the app shows it is reconnecting', sawReconnecting);
  let recovered = false;
  while (Date.now() - lostAt < 45_000 && !recovered) {
    const state = await simState(page);
    recovered = state.connected.trainer && target > 0 && state.targetPowerWatts === target;
    await sleep(500);
  }
  report.check('the trainer reconnected and ERG was re-applied', recovered, `${((Date.now() - lostAt) / 1000).toFixed(0)} s after the drop`);
  const after = requests(await simLog(page));
  report.check('control was requested again after the reconnect', after[0]?.hex === '00', after.map((entry) => entry.hex).join(', '));
  await sleep(3000);
  const later = await elapsedOf();
  report.check('the recording kept running through the drop', before !== null && later !== null && later - before >= 12, `${before}s → ${later}s`);
  await screenshot(page, args.out, 'drop-2-recovered');
  await finishAndSave(page);
  report.check('the ride with the drop saved', true);
}

const { browser, page } = await launch(args);
let crashed = null;
try {
  page.on('pageerror', (error) => report.note(`page error: ${error.message.slice(0, 160)}`));
  await signIn(page, args);
  for (const scenario of [freeRide, workoutRide, disconnectRide]) {
    try { await scenario(page); } catch (error) { report.check(`${scenario.name} ran to the end`, false, String(error.message).split('\n')[0]); await screenshot(page, args.out, `${scenario.name}-failure`).catch(() => undefined); }
  }
} catch (error) {
  crashed = error;
  report.check('the script could sign in and start', false, String(error.message).split('\n')[0]);
} finally {
  await browser.close();
}
process.exit(report.finish(args.out, 'sim-ride-report') || (crashed ? 1 : 0));
