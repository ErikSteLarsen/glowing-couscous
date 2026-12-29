/**
 * A ride's connection to its course room. It only ever reads the ride: it is told where the rider is and answers
 * with who is around. Every failure ends in "nobody around" and another attempt later, never in an error thrown
 * at the ride.
 */
import { RIDE_DRAFT_ACCOUNT_HEADER } from '../ride/ride-draft.ts';
import { defaultLook, readLook, type RiderLook } from '../ride/rider-look.ts';
import { CHAT_KEPT, SAYING_MS, chatBudget, cleanChat } from './chat.ts';
import { createMotionReporter, createRemoteTrack, type OwnPosition, type RemoteTrack } from './motion.ts';
import { ASK_MS, CLOSE, STILL_MPS, SUBPROTOCOL, motionRow, rowMotion, type AskFailure, type ChatRow, type ClientMessage, type ServerMessage } from './protocol.ts';

type Socket = Pick<WebSocket, 'send' | 'close' | 'readyState'> & {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
};

export type TogetherState = 'connecting' | 'online' | 'offline' | 'resting' | 'replaced' | 'stopped';
export type OtherRider = { id: number; name: string; look: RiderLook; watts: number | null; track: RemoteTrack };
export type Ask = { id: number; name: string };
export type FailedAsk = Ask & { reason: AskFailure };
export type ChatMessage = {
  id: number; from: number; name: string; text: string; mine: boolean;
  /** Arrival in now() time; null for what was said before this rider came. */
  at: number | null;
};
export type ChatState = { ready: boolean; messages: readonly ChatMessage[] };

type Options = {
  /** Where to connect and the pass for it. Null: riding together is off or refused, so stop trying. */
  getTicket: () => Promise<{ url: string; ticket: string } | null>;
  now: () => number;
  openSocket?: (url: string, protocols: string[]) => Socket;
  onChange?: () => void;
  random?: () => number;
};

const OPEN = 1;
const nobody: ReadonlyMap<number, OtherRider> = new Map();
const SYNC_FIRST_MS = 250;
const SYNC_EVERY_MS = 10_000;
/** A connection this quiet is dead, whatever the browser thinks. */
const SILENT_MS = 15_000;
const CONNECT_TIMEOUT_MS = 10_000;
const MAX_BACKOFF_MS = 30_000;
/** The room answers every ask; this is for when its answer never arrives. */
const ASK_GIVE_UP_MS = ASK_MS + 5000;
/** Paused or standing still this long the connection is let go, so a forgotten ride keeps no room awake. */
export const REST_MS = 300_000;
export const REST_GROUP_MS = 600_000;
const noGroup: readonly number[] = [];
/** A little stricter than the room, so nothing sent is dropped there. */
const SAY_BURST = 4;
const SAY_EVERY_MS = 2000;

/**
 * Asks for a pass into a course's room. Null when refused: riding together is off, or another account is signed in
 * than `athleteId`. Anything else throws, to be tried again, including a sign-in that can't be confirmed (401).
 */
export async function requestPass(athleteId: number, course: string, revision: number | undefined, fetcher: typeof fetch = fetch): Promise<{ url: string; ticket: string } | null> {
  const response = await fetcher('/api/ride-together/ticket', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', [RIDE_DRAFT_ACCOUNT_HEADER]: String(athleteId) },
    body: JSON.stringify({ course, revision }),
    signal: AbortSignal.timeout(CONNECT_TIMEOUT_MS),
  });
  if (response.status === 403) return null;
  if (!response.ok) throw new Error('No pass');
  return await response.json() as { url: string; ticket: string };
}

export function createTogether({ getTicket, now, onChange, random = Math.random, openSocket = (url, protocols) => new WebSocket(url, protocols) as unknown as Socket }: Options) {
  let state: TogetherState = 'connecting';
  let socket: Socket | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let attempts = 0;
  let openedAt = 0;
  let heardAt = 0;
  let riding = 0;
  // Server clock minus ours, from the quickest recent exchange: the least delayed one is the most exact.
  let samples: Array<{ offset: number; trip: number }> = [];
  let offset: number | null = null;
  let pingAt = 0;
  let pings = 0;
  let introduced = false;
  let own: (OwnPosition & { watts: number | null }) | null = null;
  let ownId: number | null = null;
  let group: readonly number[] = [];
  let asks: readonly Ask[] = [];
  let asking: Ask | null = null;
  let askedAt = 0;
  let failed: FailedAsk | null = null;
  /** The group's secret and this rider's place in it: how a room that forgot puts the group together again. */
  let groupKey: number | null = null;
  let place = 0;
  /** This connection has been told who it is, so requests can be sent. */
  let joined = false;
  /** The room just (re)admitted the rider: send what it may not know. */
  let fresh = false;
  let leaving = false;
  let cancelled = false;
  let pausedSince: number | null = null;
  let restTimer: ReturnType<typeof setTimeout> | null = null;
  /** Counts connection attempts, so an overtaken one gives up. */
  let attempt = 0;
  const reporter = createMotionReporter();
  const riders = new Map<number, OtherRider>();
  const known = new Map<number, { name: string; look: RiderLook }>();

  let chat: ChatState = { ready: false, messages: [] };
  const listeners = new Set<() => void>();
  /** The latest live message of each other rider, by their number. */
  const latest = new Map<number, ChatMessage & { at: number }>();
  const sayBudget = chatBudget(SAY_BURST, SAY_EVERY_MS);

  const serverNow = () => now() + (offset ?? 0);
  const ended = () => state === 'stopped' || state === 'replaced';
  function set(next: TogetherState) { if (state !== next) { state = next; onChange?.(); } }

  /** Chat changes go to its own subscribers, not through onChange, which redraws the whole ride. */
  function setChat(ready: boolean, messages: readonly ChatMessage[]) {
    if (chat.ready === ready && chat.messages === messages) return;
    chat = { ready, messages };
    for (const listener of listeners) listener();
  }
  function clearChat() {
    latest.clear();
    setChat(false, chat.messages.length ? [] : chat.messages);
  }
  const chatMessage = ([id, from, name, text, mine]: ChatRow, at: number | null): ChatMessage => ({ id, from, name, text, mine: mine === 1, at });

  function history(rows: ChatRow[]) {
    const before = new Map(chat.messages.map((message) => [message.id, message]));
    const messages = rows.slice(-CHAT_KEPT).map((row) => {
      const old = before.get(row[0]);
      // Numbers start over when the service does, so the words must match too.
      return chatMessage(row, old && old.name === row[2] && old.text === row[3] ? old.at : null);
    });
    for (const [from, { id }] of latest) if (!messages.some((message) => message.id === id && message.at !== null)) latest.delete(from);
    setChat(true, messages);
  }
  function heard(row: ChatRow) {
    const at = now();
    const message = chatMessage(row, at);
    for (const [from, one] of latest) if (at - one.at >= SAYING_MS) latest.delete(from);
    if (!message.mine) latest.set(message.from, { ...message, at });
    setChat(chat.ready, [...chat.messages, message].slice(-CHAT_KEPT));
  }
  function deleted(id: number) {
    for (const [from, one] of latest) if (one.id === id) latest.delete(from);
    const messages = chat.messages.filter((message) => message.id !== id);
    if (messages.length !== chat.messages.length) setChat(chat.ready, messages);
  }

  /** A socket may refuse at any moment; the ride never hears of it. */
  function send(message: ClientMessage) {
    if (socket?.readyState !== OPEN) return;
    try { socket.send(JSON.stringify(message)); } catch { /* the close handler takes over */ }
  }
  /** Forgets everything that only holds within a room. */
  function forget() {
    group = []; groupKey = null; asks = []; asking = null; leaving = false; cancelled = false;
  }
  function stopTimers() {
    if (retry) clearTimeout(retry);
    if (restTimer) clearTimeout(restTimer);
    retry = restTimer = null;
  }

  function drop(code?: number) {
    const old = socket;
    socket = null;
    joined = false;
    // The room repeats open requests on the next connection.
    asks = [];
    setChat(false, chat.messages);
    if (!old) return;
    old.onopen = old.onmessage = old.onclose = old.onerror = null;
    try { old.close(code); } catch { /* already closed */ }
  }
  function again() {
    drop();
    if (ended()) return;
    set('offline');
    if (retry) return;
    const wait = Math.min(MAX_BACKOFF_MS, 500 * 2 ** Math.min(attempts++, 6));
    retry = setTimeout(() => { retry = null; void connect(); }, wait * (0.5 + random() * 0.5));
  }

  async function connect() {
    const mine = ++attempt;
    let pass: Awaited<ReturnType<Options['getTicket']>>;
    try { pass = await getTicket(); } catch { if (mine === attempt) again(); return; }
    if (ended() || mine !== attempt) return;
    if (!pass) { stop(); return; }
    let opened: Socket;
    try { opened = openSocket(pass.url, [SUBPROTOCOL, pass.ticket]); } catch { again(); return; }
    socket = opened;
    openedAt = heardAt = now();
    opened.onopen = () => {
      heardAt = now();
      // The last clock estimate still serves until this connection has its own.
      samples = []; pings = 0; pingAt = 0;
      introduced = false;
      reporter.reset();
      ping();
    };
    opened.onmessage = ({ data }) => { heardAt = now(); try { receive(JSON.parse(String(data)) as ServerMessage); } catch { /* not for us */ } };
    opened.onerror = () => {};
    opened.onclose = ({ code }) => {
      if (code === CLOSE.replaced) { stopTimers(); clearChat(); drop(); riders.clear(); forget(); set('replaced'); return; }
      again();
    };
  }

  function ping() {
    pingAt = now();
    pings++;
    send(['p', pingAt]);
  }

  function keepOnly(near: ReadonlyMap<number, string>) {
    introduced = true;
    for (const [id, rider] of riders) if (near.get(id) !== rider.name) { riders.delete(id); known.delete(id); latest.delete(id); }
  }

  function receive(message: ServerMessage) {
    switch (message[0]) {
      case 'q': {
        const trip = Math.max(0, now() - message[1]);
        samples = [...samples.slice(-7), { offset: message[2] - (message[1] + trip / 2), trip }];
        offset = samples.reduce((best, sample) => (sample.trip < best.trip ? sample : best)).offset;
        attempts = 0;
        set('online');
        report();
        return;
      }
      case 'i':
        // The first introduction names everyone near. Others are left from before, or from before a restart.
        if (!introduced) keepOnly(new Map(message[1].map(([id, name]) => [id, name])));
        for (const [id, name, look] of message[1]) {
          const info = { name, look: readLook(look) };
          known.set(id, info);
          const rider = riders.get(id);
          if (rider) Object.assign(rider, info);
        }
        return;
      case 'g': for (const id of message[1]) { riders.delete(id); known.delete(id); latest.delete(id); } break;
      case 'h': history(message[1]); return;
      case 'w': {
        const [, ...row] = message;
        heard(row);
        return;
      }
      case 'd': deleted(message[1]); return;
      case 's':
        ownId = message[1];
        asks = [];
        fresh = true;
        break;
      case 't':
        group = message[1];
        joined = true;
        if (asking && group.includes(asking.id)) asking = null;
        if (group.length && !leaving) {
          groupKey = message[2] ?? null;
          place = Math.max(0, group.indexOf(ownId!));
        } else if (!fresh) groupKey = null; // The group ended.
        if (fresh) {
          fresh = false;
          if (leaving) { leaving = false; group = []; send(['l']); }
          else if (!group.length && groupKey !== null) send(['m', groupKey, place]);
          if (cancelled) { cancelled = false; send(['c']); }
          if (asking) { askedAt = now(); send(['j', asking.id]); }
        }
        break;
      case 'k': {
        const [, id, name] = message;
        asks = [...asks.filter((ask) => ask.id !== id), { id, name }];
        break;
      }
      case 'k0': asks = asks.filter((ask) => ask.id !== message[1]); break;
      case 'x':
        if (asking?.id !== message[1]) return;
        failed = { ...asking, reason: message[2] };
        asking = null;
        break;
      case 'x0':
        if (asking?.id !== message[1]) return;
        asking = null;
        break;
      case 'n':
        riding = message[1];
        if (!introduced) keepOnly(new Map());
        break;
      case 'r': {
        let arrived = false;
        for (const [id, ...row] of message[1]) {
          const { motion, watts } = rowMotion(row);
          const rider = riders.get(id);
          if (rider) { rider.track.receive(motion, serverNow()); rider.watts = watts; } else {
            riders.set(id, { id, ...(known.get(id) ?? { name: 'Rider', look: defaultLook }), watts, track: createRemoteTrack(motion) });
            arrived = true;
          }
        }
        if (!arrived) return;
      }
    }
    onChange?.();
  }

  function report() {
    // Without a clock estimate a description would carry the wrong time.
    if (!own || offset === null || socket?.readyState !== OPEN) return;
    const motion = reporter.next(own, serverNow());
    if (motion) send(['u', ...motionRow(motion, own.watts)]);
  }

  /** Leaves the room until the ride goes on. The group is remembered by its key. */
  function rest() {
    stopTimers();
    attempt++;
    drop(1000);
    riders.clear();
    latest.clear();
    group = []; asking = null; leaving = false; cancelled = false;
    attempts = 0;
    set('resting');
  }
  function checkRest() {
    if (pausedSince === null || ended() || state === 'resting') return;
    const left = pausedSince + (groupKey === null ? REST_MS : REST_GROUP_MS) - now();
    if (left <= 0) rest();
    else restTimer ??= setTimeout(() => { restTimer = null; checkRest(); }, left);
  }
  function wake() {
    if (state !== 'resting') return;
    set('connecting');
    void connect();
  }

  function stop() {
    stopTimers();
    clearChat();
    drop(1000);
    riders.clear();
    forget();
    set(state === 'replaced' ? 'replaced' : 'stopped');
  }

  void connect();

  return {
    /** Tells the room where the rider is. Call it several times a second; it sends only what others need. */
    update(position: OwnPosition & { watts: number | null }) {
      own = position;
      if (ended()) return;
      const t = now();
      if (position.paused || position.speedMps < STILL_MPS) {
        pausedSince ??= t;
        checkRest();
      } else {
        pausedSince = null;
        if (restTimer) { clearTimeout(restTimer); restTimer = null; }
        wake();
      }
      if (asking && t - askedAt > ASK_GIVE_UP_MS) { failed = { ...asking, reason: 'late' }; asking = null; onChange?.(); }
      if (!socket) return;
      if (socket.readyState !== OPEN) { if (t - openedAt > CONNECT_TIMEOUT_MS) again(); return; }
      if (t - heardAt > SILENT_MS) { again(); return; }
      if (t - pingAt >= (pings < 6 ? SYNC_FIRST_MS : SYNC_EVERY_MS)) ping();
      report();
    },
    /** Asks to ride with someone, also before the connection is up. One request at a time. */
    ask(id: number, name: string) {
      if (ended() || asking || id === ownId || group.includes(id)) return;
      asking = { id, name };
      askedAt = now();
      failed = null;
      if (joined) send(['j', id]);
      else if (state === 'resting') {
        pausedSince = now();
        wake();
      }
      onChange?.();
    },
    cancelAsk() {
      if (!asking) return;
      asking = null;
      // The room may still hold it from before a dropped connection.
      if (joined) send(['c']); else cancelled = state !== 'resting';
      onChange?.();
    },
    answer(id: number, yes: boolean) {
      if (!asks.some((ask) => ask.id === id)) return;
      asks = asks.filter((ask) => ask.id !== id);
      if (joined) send(['a', id, yes ? 1 : 0]);
      onChange?.();
    },
    leaveGroup() {
      if (ended()) return;
      group = [];
      groupKey = null;
      if (joined) send(['l']); else leaving = state !== 'resting';
      onChange?.();
    },
    dismissFailed() {
      if (!failed) return;
      failed = null;
      onChange?.();
    },
    /** Text chat with everyone on the course, apart from `onChange`. Its parts work detached. */
    chat: {
      subscribe(listener: () => void): () => void {
        listeners.add(listener);
        return () => { listeners.delete(listener); };
      },
      /** The same object until something changes. */
      read: (): ChatState => chat,
      /** What this other rider is saying right now. Cheap enough for every frame. */
      saying(id: number): string | null {
        const message = latest.get(id);
        if (!message) return null;
        if (now() - message.at < SAYING_MS) return message.text;
        latest.delete(id);
        return null;
      },
    },
    /** Says something to everyone on the course; false when it was not sent. It shows when the room sends it back. */
    say(text: string): boolean {
      const said = cleanChat(text);
      if (!said || !chat.ready || socket?.readyState !== OPEN || !sayBudget.take(now())) return false;
      send(['w', said]);
      // A paused rider who chats is still here.
      if (pausedSince !== null) pausedSince = now();
      return true;
    },
    /** Deletes one's own message, once the room confirms. */
    unsay(id: number) {
      if (chat.ready && chat.messages.some((message) => message.id === id && message.mine)) send(['d', id]);
    },
    /** The number others know this rider by; null until the room has said. */
    get ownId() { return ownId; },
    /** The group's riders in order, leader first; empty when in none, and while not connected. */
    get group() { return joined ? group : noGroup; },
    /** Riders asking to ride with this one. */
    get asks() { return asks; },
    /** This rider's open request. */
    get asking() { return asking; },
    get failed() { return failed; },
    /** The network came back: don't wait out the pause. */
    online() { if (retry) { clearTimeout(retry); retry = null; attempts = 0; void connect(); } },
    /** Leave at once: others stop seeing the rider. */
    stop,
    get state() { return state; },
    /** The nearest others and the group. Ask each track where it is at `serverNow()`. */
    get riders(): ReadonlyMap<number, OtherRider> { return offset === null ? nobody : riders; },
    /** How many ride this course now, this rider included. */
    get riding() { return riding; },
    serverNow,
  };
}

export type Together = ReturnType<typeof createTogether>;
