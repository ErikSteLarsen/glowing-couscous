#!/usr/bin/env node
// Simulated riders on the local realtime service, with network trouble added on the way there and back.
// Measures how far each rider appears from where they really are, on everyone else's screen.
// Start the service first (`pnpm --dir realtime dev`), then:
//   node scripts/sim-ride-together.mjs --riders 20 --delay 100 --jitter 30 --stalls 1 --seconds 40 [--drop 15] [--group 5] [--steady]
// delay, jitter: ms one way. stalls: % of messages held 300 ms, as when TCP resends. drop: cut every
// connection after that many seconds. group: so many riders ask to join the first one, follow them, and one
// leaves near the end. steady: everyone holds their power.
import { parseArgs } from 'node:util';
import { createTogether } from '../lib/ride-together/client.ts';
import { keepWithGroup } from '../lib/ride-together/group.ts';
import { sign } from '../lib/ride-together/ticket.ts';
import { defaultLook } from '../lib/ride/rider-look.ts';
import { followRecorder } from '../lib/ride/course-follow.ts';
import { COURSES, createRiderState, riderPhysics, step } from '../lib/ride/virtual-course.ts';

const { values } = parseArgs({ options: Object.fromEntries([...['riders', 'delay', 'jitter', 'stalls', 'seconds', 'drop', 'url', 'spread', 'group'].map((name) => [name, { type: 'string' }]), ['steady', { type: 'boolean' }]]) });
const option = (name, fallback) => Number(values[name] ?? fallback);
const riders = option('riders', 2), delay = option('delay', 0), jitter = option('jitter', 0), stalls = option('stalls', 0) / 100;
const seconds = option('seconds', 40), drop = option('drop', 0), spread = option('spread', 300);
const grouped = Math.min(option('group', 0), riders - 1);
const url = values.url ?? 'ws://127.0.0.1:8790/ride';
const secret = process.env.RIDE_TOGETHER_SECRET ?? 'local-only-secret';
const course = COURSES.lakeside;
const room = `sim.${1 + Math.floor(Math.random() * 999)}`;
const open = new Set();
let sent = 0, received = 0, bytesUp = 0, bytesDown = 0;

/** A WebSocket on a slow line. Order is kept, as TCP does. */
function slowSocket(address, protocols) {
  const socket = new WebSocket(address, protocols);
  const lane = () => {
    let last = 0;
    const waiting = [];
    return (run) => {
      waiting.push(run);
      last = Math.max(last, performance.now() + delay + Math.random() * jitter + (Math.random() < stalls ? 300 : 0));
      // Whichever timer fires first runs the oldest message, so none overtakes another.
      setTimeout(() => waiting.shift()(), Math.max(0, last - performance.now()));
    };
  };
  open.add(socket);
  const out = lane(), back = lane();
  const wrapped = {
    onopen: null, onmessage: null, onclose: null, onerror: null,
    get readyState() { return socket.readyState; },
    send(data) { sent++; bytesUp += Buffer.byteLength(data); out(() => { if (socket.readyState === 1) socket.send(data); }); },
    close(code) { socket.close(code); },
  };
  socket.onopen = () => back(() => wrapped.onopen?.());
  socket.onmessage = ({ data }) => { received++; bytesDown += Buffer.byteLength(data); back(() => wrapped.onmessage?.({ data })); };
  socket.onclose = ({ code }) => { open.delete(socket); wrapped.onclose?.({ code }); };
  socket.onerror = () => wrapped.onerror?.();
  return wrapped;
}

const all = Array.from({ length: riders }, (_, i) => {
  const kg = 60 + Math.random() * 30, clock = (Math.random() - 0.5) * 600_000;
  const start = Math.random() * spread;
  const rider = { name: i === 1 ? 'Åse Østgård' : `Rider ${i}`, hop: 0, shift: 0, glide: 0, road: start, kg, base: 130 + Math.random() * 120, watts: 0, recorder: createRiderState(start, 8), recordedAt: performance.now() - Math.random() * 1000, view: createRiderState(start, 8), changeAt: 0 };
  rider.link = createTogether({
    now: () => Date.now() + clock,
    getTicket: async () => ({ url, ticket: await sign(secret, { purpose: 'ride', room, lapM: course.lengthM, rider: `sim-${i}`, name: rider.name, look: defaultLook, expiresAt: Date.now() + 60_000 }) }),
    openSocket: slowSocket,
  });
  return rider;
});
const byName = new Map(all.map((rider) => [rider.name, rider]));

const errors = [], steps = [];
const shownBefore = new Map();
let back = 0, missing = 0, looks = 0, stage = 0, shown = '';
const behind = [];
const began = performance.now();
let last = began, tick = 0, dropped = false, recoveredAt = null;
const cpu = process.cpuUsage();
await new Promise((done) => {
  const timer = setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now; tick++;
    const at = (now - began) / 1000;
    const [leader, ...others] = all;
    const followers = others.slice(0, grouped);
    if (grouped && stage === 0 && at > 3 && leader.link.ownId) { stage = 1; for (const rider of followers) rider.link.ask(leader.link.ownId, leader.name); }
    for (const { id } of leader.link.asks) leader.link.answer(id, true);
    if (grouped && stage === 1 && at > seconds - 6) { stage = 2; followers.at(-1).link.leaveGroup(); }
    const state = `${all.filter((rider) => rider.link.state === 'online').length} online, group of ${leader.link.group.length}`;
    if (state !== shown) { shown = state; console.error(`${at.toFixed(1)} s: ${state}`); }
    // Once a second each follower's place on the road is moved toward the group.
    if (tick % 20 === 0) for (const rider of all) {
      const { link } = rider, place = link.group.indexOf(link.ownId), ahead = place > 0 ? link.riders.get(link.group[0]) : null;
      rider.glide = 0;
      if (!ahead) continue;
      const leaderRoadM = ahead.track.distanceAt(link.serverNow());
      const move = keepWithGroup({ roadM: rider.road, speedMps: rider.view.speedMps, leaderRoadM, leaderSpeedMps: ahead.track.speedAt(link.serverNow()), place, lapM: course.lengthM });
      if (move.kind === 'hop') { rider.shift += move.metres; rider.hop = (rider.hop + 1) % 1000; } else if (move.kind === 'glide') { rider.glide = move.metres; behind.push(Math.abs(leader.road - rider.road)); }
    }
    for (const rider of all) {
      if (now > rider.changeAt) { rider.watts = values.steady ? rider.base : Math.random() < 0.15 ? rider.base * 2.2 : rider.base * (0.7 + Math.random() * 0.6); rider.changeAt = now + 5000 + Math.random() * 20_000; }
      const live = values.steady ? rider.watts : rider.watts * (0.93 + Math.random() * 0.14);
      while (now - rider.recordedAt >= 1000) { step(rider.recorder, live, 1, course, riderPhysics(rider.kg)); rider.recordedAt += 1000; }
      followRecorder(rider.view, { distanceM: rider.recorder.distanceM + rider.recorder.speedMps * (now - rider.recordedAt) / 1000, speedMps: rider.recorder.speedMps, holding: false, paused: false, powerWatts: live, riderKg: rider.kg, unpoweredSec: 0 }, dt, course);
      rider.shift += rider.glide * dt;
      rider.road = Math.max(0, rider.view.distanceM + rider.shift);
      if (tick % 5 === 0) rider.link.update({ distanceM: rider.road, speedMps: Math.max(0, rider.view.speedMps + rider.glide), paused: false, hop: rider.hop, watts: rider.watts });
    }
    if (drop && !dropped && at > drop) { dropped = true; for (const socket of open) socket.close(); }
    if (at > 6 && tick % 4 === 0) {
      let seen = 0;
      for (const viewer of all) for (const [id, other] of viewer.link.riders) {
        const truth = byName.get(other.name).road, shown = other.track.distanceAt(viewer.link.serverNow());
        errors.push(Math.abs(shown - truth));
        seen++;
        const key = `${viewer.name}/${id}`, before = shownBefore.get(key);
        if (before) { if (shown < before.shown) back++; steps.push(Math.abs((shown - before.shown) - (truth - before.truth))); }
        shownBefore.set(key, { shown, truth });
      }
      looks++;
      const expected = riders * Math.min(20, riders - 1);
      if (seen < expected) missing++;
      else if (dropped && at > drop + 0.5 && recoveredAt === null) recoveredAt = at - drop;
    }
    if (at > seconds) { clearInterval(timer); done(); }
  }, 50);
});
const groupAtEnd = all[0].link.group.length;
for (const rider of all) rider.link.stop();
const at = (list, share) => { const sorted = list.toSorted((a, b) => a - b); return Number((sorted[Math.floor(sorted.length * share)] ?? NaN).toFixed(2)); };
console.log(JSON.stringify({
  riders, delay, jitter, stalls, errorM: { p50: at(errors, 0.5), p95: at(errors, 0.95), p99: at(errors, 0.99), max: at(errors, 0.99999) },
  unevenPer200msM: { p95: at(steps, 0.95), p99: at(steps, 0.99) }, movedBack: back, incompleteShare: Number((missing / looks).toFixed(2)),
  perRiderPerSec: { sent: Number((sent / riders / seconds).toFixed(2)), received: Number((received / riders / seconds).toFixed(2)), bytesUp: Math.round(bytesUp / riders / seconds), bytesDown: Math.round(bytesDown / riders / seconds) },
  ...(grouped ? { groupAtEnd, followerBehindLeaderM: { p50: at(behind, 0.5), p95: at(behind, 0.95) } } : {}),
  ...(drop ? { allSeenAgainAfterSec: recoveredAt === null ? null : Number(recoveredAt.toFixed(1)) } : {}),
  simCpu: Number((process.cpuUsage(cpu).user / 1e6 / seconds).toFixed(2)),
}));
process.exit(0);
