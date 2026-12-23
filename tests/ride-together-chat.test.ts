import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultLook } from '../lib/ride/rider-look.ts';
import { CHAT_KEPT, CHAT_MAX, SAYING_MS, chatBudget, cleanChat } from '../lib/ride-together/chat.ts';
import { createTogether, REST_MS } from '../lib/ride-together/client.ts';
import { parseClientMessage, type ChatRow } from '../lib/ride-together/protocol.ts';
import { createRoom } from '../lib/ride-together/room.ts';

function world() {
  const told = new Map<string, unknown[][]>();
  const closed: string[] = [];
  const room = createRoom<string>({
    send: (connection, message) => { told.set(connection, [...(told.get(connection) ?? []), JSON.parse(message)]); },
    close: (connection) => { closed.push(connection); },
  });
  const heard = (connection: string, kind: string) => (told.get(connection) ?? []).filter((message) => message[0] === kind);
  const join = (key: string, now = 0) => room.join(key, { rider: key, name: key.toUpperCase(), lapM: 10_000, look: defaultLook }, now);
  const say = (key: string, text: string, now = 0) => room.message(key, key, JSON.stringify(['w', text]), now);
  const unsay = (key: string, id: number, now = 0) => room.message(key, key, JSON.stringify(['d', id]), now);
  const history = (connection: string) => heard(connection, 'h').at(-1)![1] as ChatRow[];
  return { room, closed, heard, join, say, unsay, history, forget: () => told.clear() };
}

test('a message is cleaned to one visible line', () => {
  assert.equal(cleanChat('  hi\r\n\tthere\u0007\u2028 you  '), 'hi there you');
  assert.equal(cleanChat('a\u202Eb\u2066c\u200Bd\uFEFFe'), 'abcde');
  assert.equal(cleanChat('👩\u200D🚴 🏔️'), '👩\u200D🚴 🏔️');
  assert.equal(cleanChat('a\uD800b\uDC00c\uD800\u200B\uDC00'), 'abc');
  assert.equal(cleanChat(' \u200B\u200D\uFE0F\u3164\u202E '), '');
  assert.equal(cleanChat('x'.repeat(CHAT_MAX + 20)).length, CHAT_MAX);
  assert.equal(cleanChat('🚴'.repeat(CHAT_MAX + 1)), '🚴'.repeat(CHAT_MAX));
});

test('the longest messages fit, and empty or odd ones are refused', () => {
  for (const text of ['"'.repeat(CHAT_MAX), '\\'.repeat(CHAT_MAX), '🚴'.repeat(CHAT_MAX)]) {
    assert.deepEqual(parseClientMessage(JSON.stringify(['w', text])), ['w', text]);
  }
  assert.deepEqual(parseClientMessage('["w"," a\\nb "]'), ['w', 'a b']);
  assert.deepEqual(parseClientMessage('["d",3]'), ['d', 3]);
  for (const bad of ['["w"]', '["w",""]', '["w"," \\u200b "]', '["w",5]', '["w","a","b"]', '["d",0]', '["d",1.5]', '["d","1"]', '["d",9007199254740992]']) {
    assert.equal(parseClientMessage(bad), null, bad);
  }
});

test('a budget saves up to its burst', () => {
  const budget = chatBudget(2, 1000);
  assert.deepEqual([0, 0, 0, 999, 1000, 60_000, 60_000, 60_000].map((now) => budget.take(now)), [true, true, false, false, true, true, true, false]);
});

test('everyone hears a message, and only its author owns it', () => {
  const { room, heard, join, say } = world();
  const a = join('a');
  join('b');
  assert.deepEqual(heard('a', 'h'), [['h', []]]);
  assert.equal(say('a', ' hello '), false);
  assert.deepEqual(heard('a', 'w'), [['w', 1, a.id, 'A', 'hello', 1]]);
  assert.deepEqual(heard('b', 'w'), [['w', 1, a.id, 'A', 'hello', 0]]);
  assert.equal(room.size, 2);
});

test('only the author deletes a message', () => {
  const { heard, join, say, unsay, history } = world();
  join('a'); join('b');
  say('a', 'hello');
  assert.equal(unsay('b', 1), false);
  assert.equal(heard('a', 'd').length, 0);
  unsay('a', 1);
  assert.deepEqual(heard('a', 'd'), [['d', 1]]);
  assert.deepEqual(heard('b', 'd'), [['d', 1]]);
  join('c');
  assert.deepEqual(history('c'), []);
});

test('a newcomer hears the latest that was said', () => {
  const { join, say, history } = world();
  join('a');
  for (let i = 0; i < CHAT_KEPT + 5; i++) say('a', `${i}`, i * 1500);
  join('b', 100_000);
  const rows = history('b');
  assert.equal(rows.length, CHAT_KEPT);
  assert.deepEqual([rows[0][3], rows.at(-1)![3], rows[0][4]], ['5', `${CHAT_KEPT + 4}`, 0]);
});

test('a rider who left and came back still owns what they said', () => {
  const { room, join, say, unsay, history, heard } = world();
  const first = join('a');
  join('b');
  say('a', 'back soon');
  room.disconnect('a', 'a', true, 0);
  join('a', 10);
  assert.deepEqual(history('a'), [[1, first.id, 'A', 'back soon', 1]]);
  unsay('a', 1, 10);
  assert.deepEqual(heard('b', 'd'), [['d', 1]]);
});

test('too much talk is dropped, not punished, and reconnecting does not help', () => {
  const { heard, closed, join, say } = world();
  join('a');
  for (let i = 0; i < 8; i++) say('a', 'spam');
  assert.equal(heard('a', 'w').length, 5);
  join('a');
  say('a', 'spam');
  assert.equal(heard('a', 'w').length, 5);
  say('a', 'later', 1500);
  assert.equal(heard('a', 'w').length, 6);
  assert.deepEqual(closed, []);
});

test('an empty room forgets', () => {
  const { room, join, say, history } = world();
  join('a');
  say('a', 'anyone?');
  room.disconnect('a', 'a', true, 0);
  join('b');
  assert.deepEqual(history('b'), []);
});

type Fake = NonNullable<ReturnType<NonNullable<Parameters<typeof createTogether>[0]['openSocket']>>>;
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

async function ride() {
  const clock = { at: 1000 };
  const sent: unknown[][] = [];
  const sockets: Fake[] = [];
  let changes = 0;
  const together = createTogether({
    now: () => clock.at, random: () => 0, onChange: () => { changes++; },
    getTicket: async () => ({ url: 'ws://x', ticket: 't' }),
    openSocket: () => {
      const socket: Fake = { readyState: 1, send: (data) => { sent.push(JSON.parse(String(data))); }, close: () => {}, onopen: null, onmessage: null, onclose: null, onerror: null };
      sockets.push(socket);
      return socket;
    },
  });
  await settle();
  sockets[0].onopen!();
  const receive = (...message: unknown[]) => sockets.at(-1)!.onmessage!({ data: JSON.stringify(message) });
  const said = () => sent.filter(([kind]) => kind === 'w' || kind === 'd');
  return { together, clock, sockets, receive, said, changes: () => changes };
}

test('chat waits for the room, and tells its own subscribers only', async () => {
  const { together, receive, said, changes } = await ride();
  const { subscribe, read, saying } = together.chat;
  let notified = 0;
  const unsubscribe = subscribe(() => { notified++; });
  const empty = read();
  assert.equal(empty.ready, false);
  assert.equal(together.say('hi'), false);
  together.unsay(1);
  assert.deepEqual(said(), []);
  assert.equal(read(), empty);

  receive('h', [[1, 7, 'Ola', 'earlier', 0]]);
  assert.deepEqual(read(), { ready: true, messages: [{ id: 1, from: 7, name: 'Ola', text: 'earlier', mine: false, at: null }] });
  assert.equal(saying(7), null);
  assert.equal(together.say(' \u200B '), false);
  assert.equal(together.say(' hi \n all '), true);
  assert.deepEqual(said(), [['w', 'hi all']]);
  assert.equal(read().messages.length, 1);
  receive('w', 2, 5, 'Me', 'hi all', 1);
  assert.equal(saying(5), null);
  const state = read();
  assert.equal(read(), state);
  together.unsay(1);
  together.unsay(2);
  assert.deepEqual(said().at(-1), ['d', 2]);
  assert.equal(said().length, 2);
  assert.equal(read(), state);
  receive('d', 2);
  assert.deepEqual(read().messages.map(({ id }) => id), [1]);
  assert.equal(notified, 3);
  assert.equal(changes(), 0);
  unsubscribe();
  receive('d', 1);
  assert.equal(notified, 3);
  together.stop();
});

test('what a rider is saying lasts a while, until deleted or they are gone', async () => {
  const { together, clock, receive } = await ride();
  const { saying } = together.chat;
  receive('h', []);
  receive('w', 1, 7, 'Ola', 'one', 0);
  receive('w', 2, 7, 'Ola', 'two', 0);
  clock.at += SAYING_MS - 1;
  assert.equal(saying(7), 'two');
  clock.at += 1;
  assert.equal(saying(7), null);
  receive('w', 3, 7, 'Ola', 'three', 0);
  receive('d', 3);
  assert.equal(saying(7), null);
  receive('w', 4, 7, 'Ola', 'four', 0);
  receive('g', [7]);
  assert.equal(saying(7), null);
  for (let i = 5; i < CHAT_KEPT + 10; i++) receive('w', i, 7, 'Ola', `${i}`, 0);
  assert.equal(together.chat.read().messages.length, CHAT_KEPT);
  together.stop();
  assert.deepEqual(together.chat.read(), { ready: false, messages: [] });
  assert.equal(saying(7), null);
});

test('a rider saying much is held back before the room has to', async () => {
  const { together, clock, receive } = await ride();
  receive('h', []);
  assert.deepEqual(Array.from({ length: 6 }, () => together.say('hi')), [true, true, true, true, false, false]);
  clock.at += 2000;
  assert.equal(together.say('hi'), true);
  together.stop();
});

test('a reconnect replaces the list and keeps when each message arrived', async () => {
  const { together, clock, sockets, receive } = await ride();
  receive('h', []);
  receive('w', 1, 7, 'Ola', 'same', 0);
  receive('w', 2, 7, 'Ola', 'old words', 0);
  sockets[0].onclose!({ code: 1006 });
  assert.equal(together.chat.read().ready, false);
  assert.equal(together.chat.read().messages.length, 2);
  assert.equal(together.say('hi'), false);
  together.online();
  await new Promise((resolve) => setTimeout(resolve, 300));
  sockets.at(-1)!.onopen!();
  clock.at += 1000;
  receive('h', [[1, 7, 'Ola', 'same', 0], [2, 7, 'Ola', 'new words', 0]]);
  assert.equal(together.chat.read().ready, true);
  assert.deepEqual(together.chat.read().messages.map(({ at }) => at), [1000, null]);
  together.stop();
});

test('chatting while paused keeps the rider from resting', async () => {
  const { together, clock, receive } = await ride();
  const paused = { distanceM: 0, speedMps: 0, paused: true, watts: null };
  receive('h', []);
  together.update(paused);
  clock.at += REST_MS - 1;
  receive('n', 1);
  assert.equal(together.say('still here'), true);
  clock.at += 2;
  together.update(paused);
  assert.notEqual(together.state, 'resting');
  clock.at += REST_MS;
  together.update(paused);
  assert.equal(together.state, 'resting');
  together.stop();
});
