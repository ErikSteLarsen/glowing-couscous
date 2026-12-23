#!/usr/bin/env node
// Simulated riders to ride with, on the local realtime service. They wait for the first real rider on the course,
// line up around them and ride at their own power. Anyone who gets too far away comes back round, unless in a group.
// They say yes to an ask after a moment (--decline says no), and --ask has the first of them ask someone by name.
// --chat has them talk once they have met you, and answer what you say; --say has the first of them say one thing.
//   node scripts/ride-together-riders.mjs --course lakeside --riders 6 [--decline] [--ask Kari] [--chat] [--say "Hi"]
import { parseArgs } from 'node:util';
import { createTogether } from '../lib/ride-together/client.ts';
import { keepWithGroup } from '../lib/ride-together/group.ts';
import { lapGap } from '../lib/ride-together/room.ts';
import { sign } from '../lib/ride-together/ticket.ts';
import { defaultLook, palettes } from '../lib/ride/rider-look.ts';
import { COURSES, createRiderState, isCourseId, lapDistance, riderPhysics, step } from '../lib/ride/virtual-course.ts';

const { values } = parseArgs({ options: {
  course: { type: 'string', default: 'lakeside' }, riders: { type: 'string', default: '6' }, url: { type: 'string', default: 'ws://127.0.0.1:8790' },
  decline: { type: 'boolean', default: false }, ask: { type: 'string' }, chat: { type: 'boolean', default: false }, say: { type: 'string' },
} });
if (!isCourseId(values.course) || !['127.0.0.1', 'localhost'].includes(new URL(values.url).hostname)) throw new Error('Choose a known course and the local realtime service.');
const course = COURSES[values.course];
const secret = process.env.RIDE_TOGETHER_SECRET ?? 'local-only-secret';
const NAMES = ['Ingrid', 'Jonas', 'Sofie', 'Mats', 'Nora', 'Emil', 'Thea', 'Oskar', 'Maja', 'Henrik', 'Ida', 'Lars', 'Vilde', 'Sander', 'Live', 'Tobias', 'Selma', 'Aksel', 'Ella', 'Filip', 'Tuva', 'Magnus', 'Frida', 'Noah'];
const FAR_M = 500;
const THINK_MS = 2000;
const LINES = ['Hi all!', 'Nice pace today.', 'Good legs out there!', 'Enjoy your ride.', 'That climb woke me up.', 'Lovely day for it.', 'Keep it up!', 'Anyone for a steady lap?', 'Just warming up here.', 'Last effort, then coffee.'];
const pick = (palette, i) => palettes[palette][i % palettes[palette].length].id;

const riders = Array.from({ length: Math.min(60, Number(values.riders)) }, (_, i) => {
  const name = NAMES[i] ?? `Rider ${i + 1}`;
  const look = { ...defaultLook, body: i % 2 ? 'female' : 'male', jersey: pick('jersey', i), helmet: pick('helmet', i), frame: pick('frame', i) };
  return {
    name, base: 125 + ((i * 53) % 110), watts: 150, changeAt: 0, state: createRiderState(400 + i * 60, 7),
    hop: 0, glide: 0, groupAt: 0, askedAt: new Map(),
    link: createTogether({
      now: Date.now,
      getTicket: async () => ({ url: `${values.url}/ride`, ticket: await sign(secret, { purpose: 'ride', room: `${course.id}.2`, lapM: course.lengthM, rider: `simulated-${i}`, name, look, expiresAt: Date.now() + 60_000 }) }),
    }),
  };
});
const ours = new Set(riders.map(({ name }) => name));
const person = () => {
  for (const { link } of riders) for (const other of link.riders.values()) if (!ours.has(other.name)) return other.track.distanceAt(link.serverNow());
  return null;
};
const jump = (rider, metres) => {
  let at = rider.state.distanceM + metres;
  while (at < 0) at += course.lengthM;
  rider.state = createRiderState(at, rider.state.speedMps);
  rider.hop = (rider.hop + 1) % 1000;
};

/** Once a second a follower's place is moved toward the group, as in a real ride. */
function follow(rider) {
  const { link } = rider;
  const place = link.group.indexOf(link.ownId);
  const leader = place > 0 ? link.riders.get(link.group[0]) : null;
  rider.glide = 0;
  if (!leader) return;
  const move = keepWithGroup({
    roadM: rider.state.distanceM, speedMps: rider.state.speedMps, leaderRoadM: leader.track.distanceAt(link.serverNow()),
    leaderSpeedMps: leader.track.speedAt(link.serverNow()), place, lapM: course.lengthM,
  });
  if (move.kind === 'hop') jump(rider, move.metres);
  else if (move.kind === 'glide') rider.glide = move.metres;
}

function answer(rider, now) {
  for (const { id, name } of rider.link.asks) {
    if (!rider.askedAt.has(id)) rider.askedAt.set(id, now);
    else if (now - rider.askedAt.get(id) > THINK_MS) {
      rider.askedAt.delete(id);
      rider.link.answer(id, !values.decline);
      console.log(`${rider.name} told ${name} ${values.decline ? 'not now' : 'yes'}.`);
    }
  }
}

let wanted = values.ask, reported = false;
function askByName() {
  const [first] = riders;
  if (wanted) {
    const other = [...first.link.riders.values()].find(({ name }) => name === wanted);
    if (!other) return;
    first.link.ask(other.id, other.name);
    console.log(`${first.name} asked to ride with ${other.name}.`);
    wanted = undefined;
  } else if (values.ask && !reported && !first.link.asking) {
    reported = true;
    console.log(first.link.failed ? `${first.name}'s ask failed: ${first.link.failed.reason}.` : `${first.name} is riding with ${values.ask}.`);
  }
}

let metAt = null, chatAt = 0, replyAt = null, heardId = 0, toSay = values.say;
const anyOf = (list) => list[Math.floor(Math.random() * list.length)];
function speak() {
  const rider = anyOf(riders), line = anyOf(LINES);
  if (rider.link.say(line)) console.log(`${rider.name} said "${line}"`);
}
function talk(now) {
  if (metAt === null) return;
  if (toSay && now - metAt >= 3000 && riders[0].link.say(toSay)) toSay = undefined;
  if (!values.chat) return;
  if (replyAt !== null && now >= replyAt) { replyAt = null; speak(); }
  if (now >= chatAt) {
    if (chatAt) speak();
    chatAt = now + 6000 + Math.random() * 8000;
  }
}
riders[0]?.link.chat.subscribe(() => {
  for (const { id, name, text, at } of riders[0].link.chat.read().messages) {
    if (at === null || id <= heardId) continue;
    heardId = id;
    if (ours.has(name)) continue;
    console.log(`${name} said "${text}"`);
    replyAt = performance.now() + THINK_MS;
  }
});

let met = false, last = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000);
  last = now;
  const at = person();
  if (at !== null && !met) console.log('A rider joined. Lining up around them.');
  if (at !== null) metAt ??= now;
  askByName();
  talk(now);
  riders.forEach((rider, i) => {
    if (at !== null && !rider.link.group.length) {
      const gap = lapGap(at, rider.state.distanceM, course.lengthM);
      // First around the rider, later in from the other side.
      if (!met) jump(rider, lapDistance(at + [-6, 12, 30, -25, 70, 140][i % 6] + Math.floor(i / 6) * 45, course) - rider.state.distanceM);
      else if (Math.abs(gap) > FAR_M) jump(rider, -gap - Math.sign(gap) * (FAR_M - 60));
    }
    answer(rider, now);
    if (now - rider.groupAt >= 1000) { rider.groupAt = now; follow(rider); }
    if (now > rider.changeAt) { rider.watts = rider.base * (0.8 + Math.random() * 0.45); rider.changeAt = now + 8000 + Math.random() * 25_000; }
    step(rider.state, rider.watts * (0.96 + Math.random() * 0.08), dt, course, riderPhysics(75));
    rider.state.distanceM = Math.max(0, rider.state.distanceM + rider.glide * dt);
    rider.link.update({ distanceM: rider.state.distanceM, speedMps: Math.max(0, rider.state.speedMps + rider.glide), paused: false, hop: rider.hop, watts: i % 3 ? rider.watts : null });
  });
  met = at !== null;
}, 100);
process.on('SIGINT', () => { for (const { link } of riders) link.stop(); process.exit(0); });
console.log(`${riders.length} simulated riders on ${course.name}. Stop with Ctrl+C.`);
