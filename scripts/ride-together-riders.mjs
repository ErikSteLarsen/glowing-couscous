#!/usr/bin/env node
// Simulated riders to ride with, on the local realtime service. They wait for the first real rider on the course,
// line up around them and ride at their own power. Anyone who gets too far away comes back round.
//   node scripts/ride-together-riders.mjs --course lakeside --riders 6
import { parseArgs } from 'node:util';
import { createTogether } from '../lib/ride-together/client.ts';
import { lapGap } from '../lib/ride-together/room.ts';
import { sign } from '../lib/ride-together/ticket.ts';
import { COURSES, createRiderState, isCourseId, lapDistance, riderPhysics, step } from '../lib/ride/virtual-course.ts';

const { values } = parseArgs({ options: { course: { type: 'string', default: 'lakeside' }, riders: { type: 'string', default: '6' }, url: { type: 'string', default: 'ws://127.0.0.1:8790' } } });
if (!isCourseId(values.course) || !['127.0.0.1', 'localhost'].includes(new URL(values.url).hostname)) throw new Error('Choose a known course and the local realtime service.');
const course = COURSES[values.course];
const secret = process.env.RIDE_TOGETHER_SECRET ?? 'local-only-secret';
const NAMES = ['Ingrid', 'Jonas', 'Sofie', 'Mats', 'Nora', 'Emil', 'Thea', 'Oskar', 'Maja', 'Henrik', 'Ida', 'Lars', 'Vilde', 'Sander', 'Live', 'Tobias', 'Selma', 'Aksel', 'Ella', 'Filip', 'Tuva', 'Magnus', 'Frida', 'Noah'];
const FAR_M = 500;

const riders = Array.from({ length: Math.min(60, Number(values.riders)) }, (_, i) => {
  const name = NAMES[i] ?? `Rider ${i + 1}`;
  return {
    name, base: 125 + ((i * 53) % 110), watts: 150, changeAt: 0, paused: 0, state: createRiderState(400 + i * 60, 7),
    link: createTogether({
      now: Date.now,
      getTicket: async () => ({ url: `${values.url}/ride`, ticket: await sign(secret, { room: `${course.id}.2`, lapM: course.lengthM, rider: `simulated-${i}`, name, expiresAt: Date.now() + 60_000 }) }),
    }),
  };
});
const ours = new Set(riders.map(({ name }) => name));
const person = () => {
  for (const { link } of riders) for (const other of link.riders.values()) if (!ours.has(other.name)) return other.track.distanceAt(link.serverNow());
  return null;
};

let met = false, last = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(0.5, (now - last) / 1000);
  last = now;
  const at = person();
  if (at !== null && !met) console.log('A rider joined. Lining up around them.');
  riders.forEach((rider, i) => {
    if (at !== null) {
      const gap = lapGap(at, rider.state.distanceM, course.lengthM);
      if (!met || Math.abs(gap) > FAR_M) {
        // First around the rider, later in from the other side.
        const place = met ? -Math.sign(gap) * (FAR_M - 60) : [-6, 12, 30, -25, 70, 140][i % 6] + Math.floor(i / 6) * 45;
        rider.state = createRiderState(lapDistance(at + place, course), rider.state.speedMps);
      }
    }
    if (now > rider.changeAt) { rider.watts = rider.base * (0.8 + Math.random() * 0.45); rider.changeAt = now + 8000 + Math.random() * 25_000; }
    step(rider.state, rider.watts * (0.96 + Math.random() * 0.08), dt, course, riderPhysics(75));
    rider.link.update({ distanceM: rider.state.distanceM, speedMps: rider.state.speedMps, paused: false, watts: i % 3 ? rider.watts : null });
  });
  met = at !== null;
}, 100);
process.on('SIGINT', () => { for (const { link } of riders) link.stop(); process.exit(0); });
console.log(`${riders.length} simulated riders on ${course.name}. Stop with Ctrl+C.`);
