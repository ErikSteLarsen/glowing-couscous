import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultLook } from '../lib/ride/rider-look.ts';
import { createTogether, requestPass } from '../lib/ride-together/client.ts';
import { createMotionReporter, createRemoteTrack, predict, type Motion } from '../lib/ride-together/motion.ts';
import { CLOSE, MAX_MESSAGE_BYTES, motionRow, parseClientMessage } from '../lib/ride-together/protocol.ts';
import { GRACE_MS, LONG_PAUSE_MS, createRoom, lapGap } from '../lib/ride-together/room.ts';
import { readRiding, readTicket, sign, verify } from '../lib/ride-together/ticket.ts';

const riding = (distanceM: number, atMs: number, speedMps = 8): Motion => ({ distanceM, speedMps, accelMps2: 0, atMs, paused: false, hop: 0 });
const say = (motion: Motion, watts: number | null = null) => JSON.stringify(['u', ...motionRow(motion, watts)]);

function world() {
  const told = new Map<string, unknown[][]>();
  const closed: Array<[string, number]> = [];
  const room = createRoom<string>({
    send: (connection, message) => { told.set(connection, [...(told.get(connection) ?? []), JSON.parse(message)]); },
    close: (connection, code) => { closed.push([connection, code]); },
  });
  const heard = (connection: string, kind: string) => (told.get(connection) ?? []).filter((message) => message[0] === kind);
  const join = (key: string, now = 0, connection = key) => room.join(connection, { rider: key, name: key.toUpperCase(), lapM: 10_000, look: defaultLook }, now);
  return { room, closed, heard, join, forget: () => told.clear() };
}

test('steady riding needs only heartbeats, and a surge is reported at once', () => {
  const reporter = createMotionReporter();
  let sent = 0;
  for (let t = 0; t < 10_000; t += 250) if (reporter.next({ distanceM: 8 * t / 1000, speedMps: 8, paused: false }, t)) sent++;
  assert.equal(sent, 4);
  assert.ok(reporter.next({ distanceM: 80.5, speedMps: 9, paused: false }, 10_000));
});

test('a pause and a restart are reported at once', () => {
  const reporter = createMotionReporter();
  reporter.next({ distanceM: 0, speedMps: 8, paused: false }, 0);
  assert.equal(reporter.next({ distanceM: 0.8, speedMps: 8, paused: true }, 100)?.paused, true);
  assert.equal(reporter.next({ distanceM: 0.8, speedMps: 8, paused: false }, 200)?.paused, false);
});

test('a late description is carried to the present, and coasting ends', () => {
  assert.equal(predict(riding(100, 0), 500), 104);
  assert.equal(predict(riding(100, 0), 60_000), 148);
  assert.equal(predict({ ...riding(100, 0), paused: true }, 60_000), 100);
});

test('a braking rider never rolls backwards', () => {
  const motion = { ...riding(100, 0, 1), accelMps2: -4 };
  for (let t = 0; t < 6000; t += 100) assert.ok(predict(motion, t) >= 100);
});

test('corrections blend in without a jump or a step back', () => {
  const track = createRemoteTrack(riding(100, 0));
  let before = track.distanceAt(1000);
  track.receive(riding(106.5, 1000), 1000);
  for (let t = 1000; t < 4000; t += 16) {
    const at = track.distanceAt(t);
    assert.ok(at >= before && at - before < 0.5, `${before} to ${at}`);
    before = at;
  }
  assert.ok(Math.abs(before - predict(riding(106.5, 1000), 3992)) < 0.05);
});

test('the gap goes the short way round the loop', () => {
  assert.equal(lapGap(9_900, 100, 10_000), 200);
  assert.equal(lapGap(100, 9_900, 10_000), -200);
  assert.equal(lapGap(100, 30_150, 10_000), 50);
});

test('each rider sees the 20 nearest, across the start line too', () => {
  const { room, heard, join } = world();
  for (let i = 0; i < 40; i++) { join(`r${i}`); room.message(`r${i}`, `r${i}`, say(riding(i * 250, 0, 0)), 0); }
  room.flush(0);
  const names = (heard('r0', 'i')[0][1] as Array<[number, string]>).map(([, name]) => name);
  assert.equal(names.length, 20);
  assert.ok(names.includes('R39') && names.includes('R10') && !names.includes('R20') && !names.includes('R0'));
  assert.equal((heard('r0', 'r')[0][1] as unknown[]).length, 20);
  assert.deepEqual(heard('r0', 'n'), [['n', 40]]);
});

test('a change is told once', () => {
  const { room, heard, join, forget } = world();
  for (const key of ['a', 'b']) { join(key); room.message(key, key, say(riding(0, 0)), 0); }
  room.flush(0);
  forget();
  room.flush(100);
  assert.equal(heard('a', 'r').length, 0);
  room.message('b', 'b', say(riding(4, 500)), 500);
  room.flush(500);
  assert.equal(heard('a', 'r').length, 1);
  assert.equal(heard('b', 'r').length, 0);
});

test('a brief disconnect goes unseen, a long one or leaving does not', () => {
  const { room, heard, join, forget } = world();
  const [, b] = ['a', 'b'].map((key) => { const member = join(key); room.message(key, key, say(riding(0, 0)), 0); return member; });
  room.flush(0);
  forget();
  room.disconnect('b', 'b', false, 0);
  room.flush(3000);
  assert.equal(heard('a', 'g').length, 0);
  const again = join('b', 4000, 'b2');
  assert.equal(again.id, b.id);
  room.message('b2', 'b', say(riding(30, 4000)), 4000);
  room.flush(4000);
  assert.equal(heard('a', 'g').length, 0);
  room.disconnect('b2', 'b', false, 0);
  room.message('a', 'a', say(riding(100, 15_000)), 15_000);
  room.flush(4000 + GRACE_MS);
  assert.deepEqual(heard('a', 'g'), [['g', [b.id]]]);
  assert.equal(room.count(4000 + GRACE_MS), 1);
  room.disconnect('a', 'a', true, 0);
  assert.equal(room.size, 0);
});

test('the newest device takes the place of the older one, whose late close changes nothing', () => {
  const { room, closed, join } = world();
  join('a', 0, 'laptop');
  room.message('laptop', 'a', say(riding(0, 0)), 0);
  join('a', 10, 'tablet');
  assert.deepEqual(closed, [['laptop', CLOSE.replaced]]);
  room.disconnect('laptop', 'a', true, 0);
  room.message('laptop', 'a', say(riding(999, 20)), 20);
  assert.equal(room.count(20), 1);
});

test('a long pause no longer counts as riding', () => {
  const { room, join } = world();
  join('a');
  for (let t = 0; t <= LONG_PAUSE_MS; t += 5000) room.message('a', 'a', say({ ...riding(5, t), paused: true }), t);
  assert.equal(room.count(LONG_PAUSE_MS - 1), 1);
  assert.equal(room.count(LONG_PAUSE_MS), 0);
});

test('a running ride that stands still for five minutes stops counting until it moves', () => {
  const { room, join } = world();
  join('a');
  for (let t = 0; t <= LONG_PAUSE_MS; t += 5000) room.message('a', 'a', say({ ...riding(5, t), speedMps: 0 }), t);
  assert.equal(LONG_PAUSE_MS, 5 * 60_000);
  assert.equal(room.count(LONG_PAUSE_MS - 1), 1);
  assert.equal(room.count(LONG_PAUSE_MS), 0);
  room.message('a', 'a', say(riding(6, LONG_PAUSE_MS + 1000)), LONG_PAUSE_MS + 1000);
  assert.equal(room.count(LONG_PAUSE_MS + 1000), 1);
});

test('a rider who finishes is gone at once, and one who drops out within seconds', () => {
  const { room, join } = world();
  join('done'); join('lost');
  for (const who of ['done', 'lost']) room.message(who, who, say(riding(5, 0)), 0);
  assert.equal(room.count(0), 2);
  room.disconnect('done', 'done', true, 0);
  assert.equal(room.count(0), 1);
  room.disconnect('lost', 'lost', false, 0);
  assert.equal(room.count(GRACE_MS), 0);
});

test('a flood or a malformed message ends the connection', () => {
  const { room, closed, join } = world();
  join('a');
  for (let i = 0; i < 40; i++) room.message('a', 'a', '["p",1]', 0);
  assert.deepEqual(closed[0], ['a', CLOSE.misuse]);
  join('b');
  room.message('b', 'b', '{"x":1}', 0);
  assert.deepEqual(closed.at(-1), ['b', CLOSE.misuse]);
});

test('the room accepts only plausible movement', () => {
  assert.ok(parseClientMessage(say(riding(1, 1), 250)));
  for (const bad of ['["u",1,2,0,1,0,null]', '["u",1,99,0,1,0,null,0]', '["u",-1,2,0,1,0,null,0]', '["u",1,2,0,1,2,null,0]', '["u","1",2,0,1,0,null,0]', '["u",1,2,0,1,0,9999,0]', '["u",1,2,0,1,0,null,1000]', '["u",1,2,0,1,0,null,0.5]', '["j",0]', '["j",1.5]', '["j",2147483648]', '["a",1,2]', '["a",1]', '["l",1]', '["x"]', '[', ' '.repeat(MAX_MESSAGE_BYTES + 1), 5]) assert.equal(parseClientMessage(bad), null, String(bad));
});

test('a ticket holds only with its signature and before it expires', async () => {
  const token = await sign('s', { room: 'lakeside.2', name: 'Åse 🚴', expiresAt: 1000 });
  assert.deepEqual(await verify('s', token, 999), { room: 'lakeside.2', name: 'Åse 🚴', expiresAt: 1000 });
  assert.equal(await verify('s', token, 1000), null);
  assert.equal(await verify('other', token, 0), null);
  assert.equal(await verify('s', `x${token}`, 0), null);
  assert.equal(await verify('s', 'nonsense', 0), null);
});

test('a pass for one use does not serve as the other, and nonsense is refused without throwing', async () => {
  const ride = { purpose: 'ride', room: 'lakeside.2', lapM: 1000, rider: 'r', name: 'n', expiresAt: 10 };
  const riding = { purpose: 'riding', rooms: ['lakeside.2'], expiresAt: 10 };
  const [rideToken, ridingToken] = [await sign('s', ride), await sign('s', riding)];
  assert.ok(await readTicket('s', rideToken, 0));
  assert.ok(await readRiding('s', ridingToken, 0));
  assert.equal(await readTicket('s', ridingToken, 0), null);
  assert.equal(await readRiding('s', rideToken, 0), null);
  for (const bad of [{ ...riding, rooms: 'lakeside.2' }, { ...riding, rooms: [1] }, { expiresAt: 10 }, []]) assert.equal(await readRiding('s', await sign('s', bad), 0), null);
  for (const bad of ['', '.', 'a.b', '%%%.###', `${btoa('null')}.x`]) assert.equal(await readRiding('s', bad, 0), null);
});

test('no service, a refused pass and a throwing socket never reach the ride', async () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const position = { distanceM: 1, speedMps: 8, paused: false, watts: 200 };
  const failing = createTogether({ now: Date.now, getTicket: async () => { throw new Error('offline'); } });
  await settle();
  failing.update(position);
  assert.equal(failing.state, 'offline');
  failing.stop();
  assert.equal(failing.state, 'stopped');
  const refused = createTogether({ now: Date.now, getTicket: async () => null });
  await settle();
  refused.update(position);
  assert.equal(refused.state, 'stopped');
  const throwing = createTogether({ now: Date.now, getTicket: async () => ({ url: 'ws://x', ticket: 't' }), openSocket: () => { throw new Error('blocked'); } });
  await settle();
  throwing.update(position);
  assert.equal(throwing.state, 'offline');
  throwing.stop();
});

test('an unconfirmed sign-in is asked again, a refused pass ends riding together', async () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  let status = 401;
  const accounts: Array<string | null> = [];
  const fetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    accounts.push(new Headers(init?.headers).get('X-Ride-Athlete'));
    return Response.json({}, { status });
  }) as typeof fetch;
  const link = createTogether({ now: Date.now, getTicket: () => requestPass(7, 'lakeside', 2, fetcher) });
  await settle();
  assert.equal(link.state, 'offline');
  status = 403;
  link.online();
  await settle();
  assert.equal(link.state, 'stopped');
  assert.deepEqual(accounts, ['7', '7']);
});
