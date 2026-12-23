import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultLook } from '../lib/ride/rider-look.ts';
import { createTogether } from '../lib/ride-together/client.ts';
import { drift, slotBehindM, slotSideM } from '../lib/ride-together/formation.ts';
import { HOP_M, keepWithGroup } from '../lib/ride-together/group.ts';
import { createMotionReporter, createRemoteTrack, type Motion } from '../lib/ride-together/motion.ts';
import { ASK_MS, CLOSE, GROUP_MAX, motionRow } from '../lib/ride-together/protocol.ts';
import { COOLDOWN_MS, GRACE_MS, LONG_PAUSE_MS, createRoom, type Member } from '../lib/ride-together/room.ts';

const riding = (distanceM: number, atMs: number, speedMps = 8): Motion => ({ distanceM, speedMps, accelMps2: 0, atMs, paused: false, hop: 0 });
const say = (motion: Motion) => JSON.stringify(['u', ...motionRow(motion, null)]);

type Told = unknown[];
function world() {
  const told = new Map<string, Told[]>();
  const closed: Array<[string, number]> = [];
  const members = new Map<string, Member>();
  const room = createRoom<string>({
    send: (connection, message) => { told.set(connection, [...(told.get(connection) ?? []), JSON.parse(message)]); },
    close: (connection, code) => { closed.push([connection, code]); },
  });
  const heard = (connection: string, kind: string) => (told.get(connection) ?? []).filter((message) => message[0] === kind);
  const id = (key: string) => members.get(key)!.id;
  const join = (key: string, now = 0, at = 0, connection = key) => {
    members.set(key, room.join(connection, { rider: key, name: key.toUpperCase(), lapM: 10_000, look: defaultLook }, now));
    room.message(connection, key, say(riding(at, now)), now);
  };
  const send = (key: string, message: unknown[], now = 0, connection = key) => room.message(connection, key, JSON.stringify(message), now);
  const ask = (from: string, to: string, now = 0) => send(from, ['j', id(to)], now);
  const answer = (from: string, to: string, yes: boolean, now = 0) => send(from, ['a', id(to), yes ? 1 : 0], now);
  const together = (from: string, to: string, now = 0) => { ask(from, to, now); answer(to, from, true, now); };
  const group = (key: string) => (heard(key, 't').at(-1)![1] as number[]);
  const last = (key: string, kind: string) => heard(key, kind).at(-1);
  return { room, closed, heard, join, id, send, ask, answer, together, group, last, members, forget: () => told.clear() };
}

test('each rider is told a random number of their own', () => {
  const { join, id, heard, group } = world();
  for (const key of ['a', 'b', 'c']) join(key);
  assert.deepEqual(heard('a', 's'), [['s', id('a')]]);
  assert.deepEqual(group('a'), []);
  assert.equal(new Set(['a', 'b', 'c'].map(id)).size, 3);
  for (const key of ['a', 'b', 'c']) assert.ok(Number.isInteger(id(key)) && id(key) > 0 && id(key) <= 0x7fff_ffff);
});

test('a clashing random number is drawn again', () => {
  const draws = [0, 5, 5, 6];
  const room = createRoom<string>({ send: () => {}, close: () => {}, random: () => draws.shift()! });
  const join = (key: string) => room.join(key, { rider: key, name: key, lapM: 1000, look: defaultLook }, 0).id;
  assert.deepEqual([join('a'), join('b')], [5, 6]);
});

test('an ask, a yes, and both see the group with the one asked leading', () => {
  const { join, ask, answer, heard, group, last, id } = world();
  join('kari'); join('ola');
  ask('kari', 'ola');
  assert.deepEqual(last('ola', 'k'), ['k', id('kari'), 'KARI']);
  assert.equal(heard('kari', 'k').length, 0);
  answer('ola', 'kari', true);
  assert.deepEqual(last('ola', 'k0'), ['k0', id('kari')]);
  assert.deepEqual(group('kari'), [id('ola'), id('kari')]);
  assert.deepEqual(group('ola'), [id('ola'), id('kari')]);
});

test('a no and an unanswered ask both wait a minute before the next', () => {
  const { room, join, ask, answer, heard, last, send, id } = world();
  join('a'); join('b'); join('c');
  ask('a', 'b');
  answer('b', 'a', false);
  assert.deepEqual(last('a', 'x'), ['x', id('b'), 'no']);
  ask('a', 'b', 1000);
  assert.equal(heard('b', 'k').length, 1);
  assert.deepEqual(last('a', 'x'), ['x', id('b'), 'no']);
  ask('c', 'b', 1000);
  assert.equal(heard('b', 'k').length, 2);
  assert.equal(room.nextDue(), 1000 + ASK_MS);
  // Nobody says anything about the ask again: the flush settles it.
  for (const key of ['a', 'b', 'c']) send(key, ['p', 1], 20_000);
  room.flush(1000 + ASK_MS);
  assert.deepEqual(last('c', 'x'), ['x', id('b'), 'late']);
  assert.deepEqual(last('b', 'k0'), ['k0', id('c')]);
  assert.equal(room.nextDue(), null);
});

test('an answer after the time is up is no answer', () => {
  const { join, ask, answer, last, group, id } = world();
  join('a'); join('b');
  ask('a', 'b');
  answer('b', 'a', true, ASK_MS);
  assert.deepEqual(last('a', 'x'), ['x', id('b'), 'late']);
  assert.deepEqual(group('a'), []);
});

test('the cooldown ends', () => {
  const { join, ask, answer, heard, send } = world();
  join('a'); join('b');
  ask('a', 'b');
  answer('b', 'a', false);
  send('a', ['p', 1], COOLDOWN_MS);
  ask('a', 'b', COOLDOWN_MS);
  assert.equal(heard('b', 'k').length, 2);
});

test('one request at a time; repeating it is harmless', () => {
  const { join, ask, heard, id } = world();
  join('a'); join('b'); join('c');
  ask('a', 'b'); ask('a', 'b'); ask('a', 'c'); ask('a', 'a');
  assert.equal(heard('b', 'k').length, 1);
  assert.equal(heard('c', 'k').length, 0);
  assert.deepEqual(heard('a', 'x'), [['x', id('c'), 'busy']]);
});

test('asking someone in a group joins it, and the one asked answers', () => {
  const { join, together, ask, answer, heard, group, id } = world();
  for (const key of ['a', 'b', 'c']) join(key);
  together('b', 'a');
  ask('c', 'b');
  assert.equal(heard('b', 'k').length, 1);
  assert.equal(heard('a', 'k').length, 1);
  answer('b', 'c', true);
  assert.deepEqual(group('a'), [id('a'), id('b'), id('c')]);
});

test('the leader leaving hands over to the next, and one alone is no group', () => {
  const { join, together, send, room, group, id } = world();
  for (const key of ['a', 'b', 'c']) join(key);
  together('b', 'a'); together('c', 'a');
  send('a', ['l']);
  assert.deepEqual([group('a'), group('b'), group('c')], [[], [id('b'), id('c')], [id('b'), id('c')]]);
  room.disconnect('b', 'b', true);
  assert.deepEqual(group('c'), []);
});

test('accepting moves the asker out of their old group', () => {
  const { join, together, group, id } = world();
  for (const key of ['a', 'b', 'c']) join(key);
  together('b', 'a');
  together('b', 'c');
  assert.deepEqual(group('a'), []);
  assert.deepEqual(group('b'), [id('c'), id('b')]);
});

test('a group holds at most twenty', () => {
  const { join, together, ask, heard, group, last, id } = world();
  for (let i = 0; i <= GROUP_MAX; i++) join(`r${i}`);
  for (let i = 1; i < GROUP_MAX; i++) together(`r${i}`, 'r0');
  assert.equal(group('r0').length, GROUP_MAX);
  ask(`r${GROUP_MAX}`, 'r0');
  assert.deepEqual(last(`r${GROUP_MAX}`, 'x'), ['x', id('r0'), 'busy']);
  assert.equal(heard('r0', 'k').length, GROUP_MAX - 1);
});

test('a dropped connection keeps number, group and requests; a long one ends them', () => {
  const { room, join, together, ask, heard, group, id, last } = world();
  join('a'); join('b'); join('c');
  together('b', 'a');
  ask('c', 'b');
  const before = id('b');
  room.disconnect('b', 'b', false);
  join('b', 2000, 0, 'b2');
  assert.equal(id('b'), before);
  assert.deepEqual(last('b2', 's'), ['s', before]);
  assert.deepEqual(group('b2'), [id('a'), before]);
  assert.deepEqual(heard('b2', 'k'), [['k', id('c'), 'C']]);
  room.disconnect('b2', 'b', false);
  room.flush(2000 + GRACE_MS);
  assert.deepEqual(group('a'), []);
  assert.deepEqual(last('c', 'x'), ['x', before, 'gone']);
});

test('asking someone who left says so, and an asker who leaves withdraws', () => {
  const { room, join, ask, send, last, id } = world();
  join('a'); join('b');
  send('a', ['j', 12345]);
  assert.deepEqual(last('a', 'x'), ['x', 12345, 'gone']);
  ask('a', 'b');
  room.disconnect('a', 'a', true);
  assert.deepEqual(last('b', 'k0'), ['k0', id('a')]);
  assert.equal(room.nextDue(), null);
});

test('the group is always sent, besides the nearest twenty', () => {
  const { room, join, together, heard, forget, id } = world();
  join('me', 0, 0);
  join('far', 0, 4000);
  join('stranger', 0, 4500);
  for (let i = 0; i < 30; i++) join(`near${i}`, 0, 10 + i);
  together('me', 'far');
  forget();
  room.flush(0);
  // Introductions since the group formed; `forget` cleared only what came before.
  const shown = (heard('me', 'i').flatMap((message) => message[1] as Array<[number, string, unknown]>));
  assert.equal(shown.length, 21);
  assert.ok(shown.some(([rider]) => rider === id('far')));
  assert.ok(!shown.some(([rider]) => rider === id('stranger')));
  assert.deepEqual(shown[0][2], defaultLook);
});

test('a long pause takes no place among the nearest', () => {
  const { room, join, send, heard } = world();
  join('me', 0, 0);
  join('asleep', 0, 1);
  const paused = JSON.parse(say({ ...riding(1, 0), paused: true })) as unknown[];
  send('asleep', paused);
  for (let t = 5000; t <= LONG_PAUSE_MS; t += 5000) { send('asleep', paused, t); send('me', ['p', 1], t); }
  join('late', LONG_PAUSE_MS, 500);
  room.flush(LONG_PAUSE_MS);
  const names = heard('me', 'i').flatMap((message) => message[1] as Array<[number, string]>).map(([, name]) => name);
  assert.ok(names.includes('LATE') && !names.includes('ASLEEP'));
  assert.deepEqual(room.list(LONG_PAUSE_MS).map(({ name }) => name).sort(), ['LATE', 'ME']);
});

test('requests count against the flood limit', () => {
  const { join, send, closed } = world();
  join('a');
  for (let i = 0; i < 30; i++) send('a', ['l']);
  assert.deepEqual(closed[0], ['a', CLOSE.misuse]);
});

test('a jump is described at once and shown at once', () => {
  const reporter = createMotionReporter();
  const own = { distanceM: 0, speedMps: 8, paused: false, hop: 0 };
  reporter.next(own, 0);
  assert.equal(reporter.next({ ...own, distanceM: 0.8, hop: 1 }, 100)?.hop, 1);
  const track = createRemoteTrack(riding(100, 0));
  track.distanceAt(1000);
  track.receive({ ...riding(90, 1000), hop: 1 }, 1000);
  assert.equal(track.distanceAt(1000), 90);
});

test('a rider carried along by a group describes the speed on the road', () => {
  const reporter = createMotionReporter();
  let sent = 0, speed = 0;
  for (let t = 0; t <= 20_000; t += 250) {
    const motion = reporter.next({ distanceM: 11 * t / 1000, speedMps: 8, paused: false }, t);
    if (motion && t > 5000) { sent++; speed = motion.speedMps; }
  }
  assert.ok(Math.abs(speed - 11) < 0.3, String(speed));
  assert.ok(sent <= 7, String(sent));
});

test('the formation is two files that never touch, the same on every screen', () => {
  assert.equal(slotBehindM(0), 0);
  for (let place = 1; place < GROUP_MAX; place++) assert.ok(slotBehindM(place) > slotBehindM(place - 1));
  assert.notEqual(slotSideM(1), slotSideM(2));
  for (let t = 0; t < 60_000; t += 500) {
    const d = drift(123_456_789, t);
    assert.ok(Math.abs(d.sideM) <= 0.17 && Math.abs(d.alongM) <= 0.3);
    assert.deepEqual(drift(123_456_789, t), d);
  }
});

test('a follower is glided to their place, hopped when far, and left alone behind a stopped leader', () => {
  const base = { speedMps: 8, leaderRoadM: 1000, leaderSpeedMps: 8, place: 1, lapM: 10_000 };
  let roadM = 970;
  for (let i = 0; i < 60; i++) {
    const move = keepWithGroup({ ...base, roadM });
    assert.equal(move.kind, 'glide');
    if (move.kind === 'glide') roadM += 8 + move.metres;
    roadM -= 8;
  }
  assert.ok(Math.abs(roadM - (1000 - slotBehindM(1))) < 0.1, String(roadM));
  assert.equal(keepWithGroup({ ...base, roadM: 997.8 - HOP_M - 1 }).kind, 'hop');
  assert.deepEqual(keepWithGroup({ ...base, roadM: 500, leaderSpeedMps: 0 }), { kind: 'stay' });
  const slow = keepWithGroup({ ...base, roadM: 1030, speedMps: 3 });
  assert.ok(slow.kind === 'glide' && slow.metres >= -3);
});

/** A room with clients wired straight to it. */
function live() {
  let now = 0;
  const sockets = new Map<string, Fake>();
  let room = createRoom<Fake>({ send: (socket, data) => socket.onmessage?.({ data }), close: (socket, code) => socket.drop(code) });
  class Fake {
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((event: { data: unknown }) => void) | null = null;
    onclose: ((event: { code: number }) => void) | null = null;
    onerror: (() => void) | null = null;
    key: string;
    constructor(key: string) { this.key = key; }
    open() {
      this.readyState = 1;
      this.onopen?.();
      room.join(this, { rider: this.key, name: this.key, lapM: 10_000, look: { ...defaultLook, jersey: 'red' } }, now);
    }
    send(data: string) { room.message(this, this.key, data, now); }
    close() { this.readyState = 3; room.disconnect(this, this.key, true); }
    drop(code = 1006) { this.readyState = 3; room.disconnect(this, this.key, false); this.onclose?.({ code }); }
  }
  const client = (key: string) => createTogether({
    now: () => now,
    getTicket: async () => ({ url: 'ws://room', ticket: key }),
    openSocket: () => { const socket = new Fake(key); sockets.set(key, socket); return socket; },
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const restart = () => {
    const old = [...sockets.values()];
    room = createRoom<Fake>({ send: (socket, data) => socket.onmessage?.({ data }), close: (socket, code) => socket.drop(code) });
    for (const socket of old) { socket.readyState = 3; socket.onclose?.({ code: 1006 }); }
  };
  const tick = (clients: ReturnType<typeof client>[], ms = 250) => {
    for (let t = 0; t < ms; t += 250) {
      now += 250;
      for (const each of clients) each.update({ distanceM: now / 125, speedMps: 8, paused: false, watts: 200 });
      room.flush(now);
    }
  };
  return { client, sockets, settle, tick, restart };
}

test('clients: an ask made before connecting, a yes, a reconnect and leaving', async () => {
  const { client, sockets, settle, tick } = live();
  const ola = client('ola');
  await settle();
  sockets.get('ola')!.open();
  tick([ola], 1000);
  const kari = client('kari');
  kari.ask(ola.ownId!, 'ola');
  assert.equal(kari.asking?.name, 'ola');
  await settle();
  sockets.get('kari')!.open();
  tick([ola, kari], 2000);
  assert.deepEqual(ola.asks.map((ask) => ask.name), ['kari']);
  const asks = ola.asks;
  ola.answer(asks[0].id, true);
  assert.equal(ola.asks.length, 0);
  assert.equal(kari.asking, null);
  assert.deepEqual(kari.group, [ola.ownId, kari.ownId]);
  tick([ola, kari], 2000);
  assert.equal(kari.riders.get(ola.ownId!)?.look.jersey, 'red');

  const id = kari.ownId;
  sockets.get('kari')!.drop();
  kari.online();
  await settle();
  sockets.get('kari')!.open();
  tick([ola, kari], 2000);
  assert.equal(kari.ownId, id);
  assert.deepEqual(kari.group, [ola.ownId, id]);

  kari.leaveGroup();
  assert.deepEqual([kari.group, ola.group], [[], []]);
  ola.stop(); kari.stop();
});

test('clients: a no is reported and can be dismissed; leaving while offline is sent later', async () => {
  const { client, sockets, settle, tick } = live();
  const a = client('a'), b = client('b'), c = client('c');
  await settle();
  for (const key of ['a', 'b', 'c']) sockets.get(key)!.open();
  tick([a, b, c], 1000);
  b.ask(a.ownId!, 'a');
  a.answer(b.ownId!, false);
  assert.deepEqual(b.failed, { id: a.ownId, name: 'a', reason: 'no' });
  b.dismissFailed();
  assert.equal(b.failed, null);
  c.ask(a.ownId!, 'a');
  a.answer(c.ownId!, true);
  sockets.get('c')!.drop();
  c.leaveGroup();
  assert.equal(a.group.length, 2);
  c.online();
  await settle();
  sockets.get('c')!.open();
  assert.deepEqual([a.group, c.group], [[], []]);
  a.stop(); b.stop(); c.stop();
});

test('clients: a restarted service leaves no group and no stale prompt', async () => {
  const { client, sockets, settle, tick, restart } = live();
  const a = client('a'), b = client('b'), c = client('c');
  await settle();
  for (const key of ['a', 'b', 'c']) sockets.get(key)!.open();
  tick([a, b, c], 1000);
  b.ask(a.ownId!, 'a');
  a.answer(b.ownId!, true);
  c.ask(a.ownId!, 'a');
  assert.equal(a.asks.length, 1);
  restart();
  assert.equal(a.asks.length, 0);
  for (const each of [a, b, c]) each.online();
  await settle();
  for (const key of ['a', 'b', 'c']) sockets.get(key)!.open();
  tick([a, b, c], 1000);
  assert.deepEqual([a.group, b.group], [[], []]);
  // The room no longer knows the one asked for, and says so.
  assert.equal(c.asking, null);
  assert.equal(c.failed?.reason, 'gone');
  a.stop(); b.stop(); c.stop();
});

test('clients: without a service an ask gives up and nothing throws', async () => {
  let now = 0;
  const link = createTogether({ now: () => now, getTicket: async () => { throw new Error('away'); } });
  await new Promise((resolve) => setTimeout(resolve, 5));
  link.ask(7, 'Ola');
  link.answer(1, true);
  now = ASK_MS + 6000;
  link.update({ distanceM: 1, speedMps: 8, paused: false, watts: null });
  assert.deepEqual([link.asking, link.failed?.reason, link.group], [null, 'late', []]);
  link.leaveGroup();
  link.stop();
});
