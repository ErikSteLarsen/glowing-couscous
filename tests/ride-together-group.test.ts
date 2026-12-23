import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultLook } from '../lib/ride/rider-look.ts';
import { REST_GROUP_MS, REST_MS, createTogether } from '../lib/ride-together/client.ts';
import { drift, slotBehindM, slotSideM } from '../lib/ride-together/formation.ts';
import { HOP_M, keepWithGroup } from '../lib/ride-together/group.ts';
import { createMotionReporter, createRemoteTrack, type Motion } from '../lib/ride-together/motion.ts';
import { ASK_MS, CLOSE, GROUP_MAX, motionRow, parseClientMessage } from '../lib/ride-together/protocol.ts';
import { COOLDOWN_MS, GRACE_MS, LONG_PAUSE_MS, REJOIN_MS, createRoom, type Member } from '../lib/ride-together/room.ts';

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
  assert.deepEqual(last('a', 'x'), ['x', id('b'), 'soon']);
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
  room.disconnect('b', 'b', true, 0);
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
  room.disconnect('b', 'b', false, 0);
  join('b', 2000, 0, 'b2');
  assert.equal(id('b'), before);
  assert.deepEqual(last('b2', 's'), ['s', before]);
  assert.deepEqual(group('b2'), [id('a'), before]);
  assert.deepEqual(heard('b2', 'k'), [['k', id('c'), 'C']]);
  room.disconnect('b2', 'b', false, 0);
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
  room.disconnect('a', 'a', true, 0);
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
    close() { this.readyState = 3; room.disconnect(this, this.key, true, now); }
    drop(code = 1006) { this.readyState = 3; room.disconnect(this, this.key, false, now); this.onclose?.({ code }); }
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
  const tick = (clients: ReturnType<typeof client>[], ms = 250, paused: ReturnType<typeof client>[] = []) => {
    for (let t = 0; t < ms; t += 250) {
      now += 250;
      for (const each of clients) each.update({ distanceM: now / 125, speedMps: 8, paused: paused.includes(each), watts: 200 });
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

type Live = ReturnType<typeof live>;
/** Clients by name, connected; the first leads a group of those in `grouped`. */
async function connected({ client, sockets, settle, tick }: Live, names: string[], grouped = 0) {
  const clients = names.map(client);
  const open = async (keys = names) => { await settle(); for (const key of keys) sockets.get(key)!.open(); };
  await open();
  tick(clients, 1000);
  for (let i = 1; i < grouped; i++) { clients[i].ask(clients[0].ownId!, names[0]); clients[0].answer(clients[i].ownId!, true); }
  return { clients, open };
}

test('clients: a group of three comes back in order after a restart, and nothing shows meanwhile', async () => {
  const room = live();
  const { clients, open } = await connected(room, ['a', 'b', 'c', 'd'], 3);
  const [a, b, c, d] = clients;
  d.ask(a.ownId!, 'a');
  assert.equal(a.asks.length, 1);
  room.restart();
  assert.deepEqual([a.asks.length, a.group, b.group, c.group], [0, [], [], []]);
  // They come back in another order.
  for (const each of [c, d, a, b]) each.online();
  await open(['c', 'd', 'a', 'b']);
  room.tick(clients, 1000);
  for (const each of [a, b, c]) assert.deepEqual(each.group, [a.ownId, b.ownId, c.ownId]);
  assert.deepEqual(d.group, []);
  assert.equal(d.failed?.reason, 'gone');
  for (const each of clients) each.stop();
});

test('a key is sent to members only, waits a minute for company and is checked like other input', () => {
  const { room, join, send, together, heard, last } = world();
  for (const key of ['a', 'b', 'x']) join(key);
  together('b', 'a');
  const key = last('a', 't')![2] as number;
  assert.ok(Number.isSafeInteger(key) && key > 0);
  assert.equal(last('b', 't')![2], key);
  assert.ok(heard('x', 't').every((message) => message.length === 2));
  send('x', ['m', 77, 0]);
  assert.equal(room.nextDue(), REJOIN_MS);
  for (const each of ['a', 'b', 'x']) send(each, ['p', 1], 20_000);
  send('x', ['p', 1], 40_000);
  room.flush(REJOIN_MS - 1);
  assert.equal(heard('x', 't').length, 1);
  room.flush(REJOIN_MS);
  assert.deepEqual(heard('x', 't'), [['t', []], ['t', []]]);
  assert.equal(room.nextDue(), null);
  for (const bad of ['["m",0,0]', '["m",1.5,0]', '["m",9007199254740992,0]', '["m",1,20]', '["m",1,-1]', '["m","1",0]', '["m",1]', '["c",1]']) assert.equal(parseClientMessage(bad), null, bad);
  assert.ok(parseClientMessage('["m",9007199254740991,19]') && parseClientMessage('["c"]'));
});

test('silent sockets are closed and the room then has nothing left to wake for', () => {
  const { room, join, ask, closed } = world();
  join('a'); join('b');
  ask('a', 'b');
  room.flush(GRACE_MS * 2);
  assert.deepEqual(closed.map(([, code]) => code), [CLOSE.silent, CLOSE.silent]);
  assert.equal(room.size, 0);
  assert.equal(room.nextDue(), null);
});

test('clients: a forgotten pause rests after five minutes and connects again on resume', async () => {
  const room = live();
  const { clients: [a, b], open } = await connected(room, ['a', 'b']);
  room.tick([a, b], REST_MS - 1000, [a]);
  assert.equal(a.state, 'online');
  room.tick([a, b], 2000, [a]);
  assert.deepEqual([a.state, b.riders.size], ['resting', 0]);
  a.online();
  room.tick([a, b], 30_000, [a]);
  assert.equal(a.state, 'resting');
  room.tick([a, b]);
  await open(['a']);
  room.tick([a, b], 2000);
  assert.deepEqual([a.state, b.riders.size], ['online', 1]);
  a.stop(); b.stop();
});

test('clients: in a group a pause rests after ten minutes and the key brings the rider back', async () => {
  const room = live();
  const { clients, open } = await connected(room, ['a', 'b', 'c'], 3);
  const [a, b, c] = clients;
  room.tick(clients, REST_GROUP_MS - 2000, [c]);
  assert.equal(c.state, 'online');
  room.tick(clients, 3000, [c]);
  assert.deepEqual([c.state, c.group, a.group], ['resting', [], [a.ownId, b.ownId]]);
  room.tick(clients);
  await open(['c']);
  room.tick(clients, 2000);
  assert.deepEqual(c.group, [a.ownId, b.ownId, c.ownId]);
  // Leaving on purpose forgets the key: a restart brings only the other two together.
  c.leaveGroup();
  room.restart();
  for (const each of clients) each.online();
  await open();
  room.tick(clients, 1000);
  assert.deepEqual([a.group.length, b.group.length, c.group.length], [2, 2, 0]);
  for (const each of clients) each.stop();
});

test('saying yes takes back one’s own ask, and both sides are told', () => {
  const { join, ask, answer, heard, last, id, group } = world();
  for (const key of ['a', 'b', 'c']) join(key);
  ask('b', 'c');
  ask('a', 'b');
  answer('b', 'a', true);
  assert.deepEqual(last('c', 'k0'), ['k0', id('b')]);
  assert.deepEqual(heard('b', 'x0'), [['x0', id('c')]]);
  answer('c', 'b', true);
  assert.deepEqual(group('b'), [id('b'), id('a')]);
});

test('clients: asking clears only when the room confirms; a cancel reaches the one asked', async () => {
  const room = live();
  const { clients: [a, b, c] } = await connected(room, ['a', 'b', 'c']);
  b.ask(c.ownId!, 'c');
  a.ask(b.ownId!, 'b');
  b.answer(a.ownId!, true);
  assert.deepEqual([b.asking, c.asks.length, b.group.length], [null, 0, 2]);
  c.ask(a.ownId!, 'a');
  assert.equal(a.asks.length, 1);
  c.cancelAsk();
  assert.deepEqual([c.asking, c.failed, a.asks.length], [null, null, 0]);
  a.stop(); b.stop(); c.stop();
});

test('cancelling or leaving with an open ask counts as declined', () => {
  const { room, join, ask, send, heard, last, id } = world();
  join('a'); join('b');
  ask('a', 'b');
  send('a', ['c']);
  assert.deepEqual(last('b', 'k0'), ['k0', id('a')]);
  ask('a', 'b');
  assert.deepEqual(last('a', 'x'), ['x', id('b'), 'soon']);
  send('b', ['p', 1], COOLDOWN_MS);
  join('a', COOLDOWN_MS);
  ask('a', 'b', COOLDOWN_MS);
  room.disconnect('a', 'a', true, COOLDOWN_MS);
  join('a', COOLDOWN_MS + 1);
  ask('a', 'b', COOLDOWN_MS + 1);
  assert.equal(heard('b', 'k').length, 2);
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

test('a follower whose speed includes the group’s glide is shown within a metre, 100 ms away', () => {
  const reporter = createMotionReporter();
  const errors: number[] = [];
  const inFlight: Array<{ at: number; motion: Motion }> = [];
  let track: ReturnType<typeof createRemoteTrack> | null = null;
  let roadM = 0, glide = 0;
  for (let t = 0; t <= 60_000; t += 50) {
    // The leader's speed wavers, so the glide changes every second.
    if (t % 1000 === 0) glide = 1.5 * Math.sin(t / 3000) + (t % 2000 ? 0.4 : -0.4);
    roadM += (8 + glide) * 0.05;
    if (t % 250 === 0) {
      const motion = reporter.next({ distanceM: roadM, speedMps: 8 + glide, paused: false }, t);
      if (motion) inFlight.push({ at: t + 100, motion });
    }
    while (inFlight[0]?.at <= t) {
      const { motion } = inFlight.shift()!;
      if (track) track.receive(motion, t); else track = createRemoteTrack(motion);
    }
    if (track && t > 5000) errors.push(Math.abs(track.distanceAt(t) - roadM));
  }
  const p95 = errors.sort((a, b) => a - b)[Math.floor(errors.length * 0.95)];
  assert.ok(p95 < 1, String(p95));
});

/** Keeps the others heard while one is silent for long enough to be removed. */
function lose(room: ReturnType<typeof world>['room'], lost: string, others: string[], from: number) {
  room.disconnect(lost, lost, false, from);
  for (let at = from + 5000; at <= from + GRACE_MS + 5000; at += 5000) {
    for (const key of others) room.message(key, key, JSON.stringify(['p', at]), at);
    room.flush(at);
  }
  return from + GRACE_MS + 5000;
}

test('two riders ride together again after one lost the connection for a while', () => {
  const { room, join, together, send, group, last, id } = world();
  join('a'); join('b');
  together('b', 'a');
  const key = last('a', 't')![2];
  const at = lose(room, 'a', ['b'], 1000);
  assert.deepEqual(group('b'), []);
  join('a', at);
  send('a', ['m', key, 0], at);
  // The one who rode on leads, so nobody is moved but the one who comes back.
  assert.deepEqual(group('b'), [id('b'), id('a')]);
  assert.deepEqual(group('a'), [id('b'), id('a')]);
});

test('a leader who comes back to a group that rode on goes last', () => {
  const { room, join, together, send, group, last, id } = world();
  for (const key of ['a', 'b', 'c']) join(key);
  together('b', 'a'); together('c', 'a');
  const key = last('a', 't')![2];
  const at = lose(room, 'a', ['b', 'c'], 1000);
  assert.deepEqual(group('b'), [id('b'), id('c')]);
  join('a', at);
  send('a', ['m', key, 0], at);
  assert.deepEqual(group('c'), [id('b'), id('c'), id('a')]);
});

test('nobody is waited for who left on purpose', () => {
  const { room, join, together, send, group, last } = world();
  join('a'); join('b');
  together('b', 'a');
  const key = last('a', 't')![2];
  room.disconnect('a', 'a', true, 1000);
  join('a', 2000);
  send('a', ['m', key, 0], 2000);
  assert.deepEqual([group('a'), group('b')], [[], []]);
});
