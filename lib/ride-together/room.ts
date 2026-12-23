/**
 * One course's riders, in memory only. Decides who sees whom, who rides in which group and what each connection is
 * told. Pure apart from the callbacks; the Durable Object in `realtime/` owns sockets and timers.
 */
import { readLook, type RiderLook } from '../ride/rider-look.ts';
import { CHAT_KEPT, chatBudget } from './chat.ts';
import { ASK_MS, CLOSE, GROUP_MAX, MAX_ID, NEAREST, STILL_MPS, parseClientMessage, type AskFailure, type ChatRow, type ServerMessage } from './protocol.ts';

export type Member = {
  /** The rider's pseudonym from the ticket. Never sent to others. */
  rider: string;
  name: string;
  /** Number others know the rider by, in this room only. */
  id: number;
  lapM: number;
  look: RiderLook;
};

/** Members in order, leader first. Until `rebuiltBy`, those who come back after a restart get their old order. */
type Group = { key: number; members: number[]; ranks: Map<number, number>; rebuiltBy: number };
type Row = Extract<ServerMessage, ['r', unknown]>[1][number];
/** `rider` is the author's pseudonym, so it stays theirs over a new number. Never sent. */
type Said = { id: number; rider: string; from: number; name: string; text: string };
type Rider<C> = Member & {
  connection: C | null;
  row: Row | null;
  /** Counts changes, so each viewer gets each change once. */
  version: number;
  heardAt: number;
  pausedSince: number | null;
  near: Map<number, number>;
  toldCount: number;
  budget: number;
  budgetAt: number;
  chat: ReturnType<typeof chatBudget>;
};

/** A rider whose connection dropped keeps their place this long, so a reconnect isn't seen. */
export const GRACE_MS = 12_000;
/** Paused or standing still for longer no longer counts as riding. */
export const LONG_PAUSE_MS = 300_000;
/** After a no, the same rider can't be asked again for this long. */
export const COOLDOWN_MS = 60_000;
/** How long a rider with a group key waits for someone else to present it. */
export const REJOIN_MS = 60_000;
/** How long the last of a group stays reachable by its key for someone whose connection was lost. */
export const HOLD_MS = 300_000;
const NEAR_EVERY_MS = 1000;
/** A rider already shown counts as this much closer, so two at the edge don't keep swapping. */
const KEEP_M = 10;
/** Messages a rider may send per second, and saved up. */
const RATE = 8;
const BURST = 24;
/** Chat messages a rider may save up, and how often another is allowed. */
const CHAT_BURST = 5;
const CHAT_EVERY_MS = 1500;

/** Shortest way round the loop from `from` to `to`, signed. */
export function lapGap(from: number, to: number, lapM: number): number {
  const gap = (((to - from) % lapM) + lapM) % lapM;
  return gap > lapM / 2 ? gap - lapM : gap;
}

const randomId = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;
/** 53 random bits: a safe integer nobody can guess. */
function randomKey() {
  const [high, low] = crypto.getRandomValues(new Uint32Array(2));
  return (high & 0x1f_ffff) * 0x1_0000_0000 + low || 1;
}

export function createRoom<C>(io: { send: (connection: C, message: string) => void; close: (connection: C, code: number) => void; random?: () => number }) {
  const random = io.random ?? randomId;
  const riders = new Map<string, Rider<C>>();
  const byId = new Map<number, Rider<C>>();
  /** By member, and by key. */
  const groups = new Map<number, Group>();
  const byKey = new Map<number, Group>();
  /** Keys only one rider has presented so far. */
  const waiting = new Map<number, { id: number; rank: number; expiresAt: number }>();
  /** Open requests by who asks: one each. */
  const asks = new Map<number, { to: number; expiresAt: number }>();
  /** Declined pairs, by pseudonym so a reconnect doesn't clear them. */
  const declined = new Map<string, number>();
  /** The latest messages, oldest first. */
  const said: Said[] = [];
  let saidId = 0;
  let version = 0;
  let nearAt = -Infinity;

  const tell = (rider: Rider<C> | undefined, message: ServerMessage) => { if (rider && rider.connection !== null) io.send(rider.connection, JSON.stringify(message)); };
  const longPaused = (rider: Rider<C>, now: number) => rider.pausedSince !== null && now - rider.pausedSince >= LONG_PAUSE_MS;
  const isRiding = (rider: Rider<C>, now: number) => rider.row !== null && now - rider.heardAt < GRACE_MS && !longPaused(rider, now);
  const list = (now: number) => [...riders.values()].filter((rider) => isRiding(rider, now)).map(({ id, name }) => ({ id, name }));
  const pair = (asker: Rider<C>, asked: Rider<C>) => `${asker.rider}>${asked.rider}`;

  const chatRow = ({ id, rider, from, name, text }: Said, viewer: Rider<C>): ChatRow => [id, from, name, text, viewer.rider === rider ? 1 : 0];

  function speak(rider: Rider<C>, text: string, now: number) {
    // Too much is dropped, not punished.
    if (!rider.chat.take(now)) return;
    const message = { id: ++saidId, rider: rider.rider, from: rider.id, name: rider.name, text };
    said.push(message);
    if (said.length > CHAT_KEPT) said.shift();
    for (const viewer of riders.values()) tell(viewer, ['w', ...chatRow(message, viewer)]);
  }

  function unsay(rider: Rider<C>, id: number) {
    const at = said.findIndex((message) => message.id === id && message.rider === rider.rider);
    if (at < 0) return;
    said.splice(at, 1);
    for (const viewer of riders.values()) tell(viewer, ['d', id]);
  }

  function newId() {
    let id = 0;
    while (id < 1 || id > MAX_ID || byId.has(id)) id = random();
    return id;
  }

  function tellGroup({ members, key }: Group) {
    for (const id of members) tell(byId.get(id), ['t', members, key]);
  }

  /** Ends a request without an answer to the one who asked. */
  function withdraw(askerId: number) {
    const ask = asks.get(askerId);
    if (!ask) return;
    asks.delete(askerId);
    tell(byId.get(ask.to), ['k0', askerId]);
  }

  /** Withdraws a request and tells the asker too, as no failure. */
  function cancel(askerId: number) {
    const ask = asks.get(askerId);
    if (!ask) return;
    tell(byId.get(askerId), ['x0', ask.to]);
    withdraw(askerId);
  }

  function fail(askerId: number, reason: AskFailure) {
    const ask = asks.get(askerId);
    if (!ask) return;
    tell(byId.get(askerId), ['x', ask.to, reason]);
    withdraw(askerId);
  }

  /** The same one can't be asked again for a while, so prompts can't be spammed. */
  function cool(askerId: number, now: number) {
    const ask = asks.get(askerId);
    const asker = byId.get(askerId), asked = ask && byId.get(ask.to);
    if (asker && asked) declined.set(pair(asker, asked), now + COOLDOWN_MS);
  }

  function decline(askerId: number, reason: 'no' | 'late', now: number) {
    cool(askerId, now);
    fail(askerId, reason);
  }

  function unwait(id: number) {
    for (const [key, one] of waiting) if (one.id === id) waiting.delete(key);
  }

  function expire(now: number) {
    for (const [askerId, ask] of asks) if (now >= ask.expiresAt) decline(askerId, 'late', now);
    for (const [key, until] of declined) if (now >= until) declined.delete(key);
    for (const [key, one] of waiting) if (now >= one.expiresAt) { waiting.delete(key); tell(byId.get(one.id), ['t', []]); }
  }

  const last = (group: Group) => Math.max(...group.ranks.values()) + 1;

  /** `holdUntil`: the rider was lost rather than left, so someone left alone waits this long for them. */
  function leave(id: number, holdUntil?: number) {
    unwait(id);
    const group = groups.get(id);
    if (!group) return;
    const { members, ranks } = group;
    groups.delete(id);
    ranks.delete(id);
    members.splice(members.indexOf(id), 1);
    tell(byId.get(id), ['t', []]);
    // The next in order leads; one rider alone is no group.
    if (members.length === 1) {
      const [alone] = members;
      groups.delete(alone);
      byKey.delete(group.key);
      // They rode on, so they lead when the other comes back.
      if (holdUntil !== undefined) waiting.set(group.key, { id: alone, rank: -1, expiresAt: holdUntil });
      tell(byId.get(alone), ['t', []]);
    } else tellGroup(group);
    nearAt = -Infinity;
  }

  function add(group: Group, id: number, rank: number) {
    const before = group.members.findIndex((other) => group.ranks.get(other)! > rank);
    group.members.splice(before < 0 ? group.members.length : before, 0, id);
    group.ranks.set(id, rank);
    groups.set(id, group);
    byKey.set(group.key, group);
  }

  /** The group changed: requests between two who now ride together are settled, and all members hear. */
  function formed(group: Group) {
    for (const [from, { to }] of asks) if (groups.get(from) === group && groups.get(to) === group) cancel(from);
    tellGroup(group);
    nearAt = -Infinity;
  }

  /** A rider presents the key of a group this room has forgotten, or has lost them from. */
  function rejoin(rider: Rider<C>, key: number, rank: number, now: number) {
    const current = groups.get(rider.id);
    if (current) return tell(rider, ['t', current.members, current.key]);
    const other = waiting.get(key);
    if (other?.id === rider.id) return;
    unwait(rider.id);
    let group = byKey.get(key);
    if (group && group.members.length >= GROUP_MAX) return tell(rider, ['t', []]);
    if (!group) {
      if (!other) return void waiting.set(key, { id: rider.id, rank, expiresAt: now + REJOIN_MS });
      waiting.delete(key);
      group = { key, members: [], ranks: new Map(), rebuiltBy: now + REJOIN_MS };
      add(group, other.id, other.rank);
    }
    // A group that rode on is not pulled back to a returning leader.
    add(group, rider.id, now < group.rebuiltBy ? rank : last(group));
    formed(group);
  }

  function ask(asker: Rider<C>, id: number, now: number) {
    const asked = byId.get(id);
    if (asked === asker) return;
    const refuse = (reason: AskFailure) => tell(asker, ['x', id, reason]);
    if (!asked) return refuse('gone');
    const group = groups.get(id);
    if (group?.members.includes(asker.id)) return tell(asker, ['t', group.members, group.key]);
    const open = asks.get(asker.id);
    // Sent again after a reconnect: the request still stands.
    if (open) return open.to === id ? undefined : refuse('busy');
    if ((declined.get(pair(asker, asked)) ?? 0) > now) return refuse('soon');
    if ((group?.members.length ?? 0) >= GROUP_MAX) return refuse('busy');
    asks.set(asker.id, { to: id, expiresAt: now + ASK_MS });
    tell(asked, ['k', asker.id, asker.name]);
  }

  function answer(asked: Rider<C>, askerId: number, yes: boolean, now: number) {
    if (asks.get(askerId)?.to !== asked.id) return tell(asked, ['k0', askerId]);
    if (!yes) return decline(askerId, 'no', now);
    if ((groups.get(asked.id)?.members.length ?? 0) >= GROUP_MAX) return fail(askerId, 'busy');
    withdraw(askerId);
    // Saying yes takes back one's own request.
    cancel(asked.id);
    leave(askerId);
    unwait(asked.id);
    // Read after leaving: the asker's old group may have been this one's.
    let group = groups.get(asked.id);
    if (!group) {
      group = { key: randomKey(), members: [], ranks: new Map(), rebuiltBy: 0 };
      add(group, asked.id, 0);
    }
    add(group, askerId, last(group));
    formed(group);
  }

  function remove(rider: Rider<C>, now: number, holdUntil?: number) {
    leave(rider.id, holdUntil);
    cool(rider.id, now);
    withdraw(rider.id);
    for (const [askerId, { to }] of asks) if (to === rider.id) fail(askerId, 'gone');
    riders.delete(rider.rider);
    byId.delete(rider.id);
    if (!riders.size) said.length = 0;
    for (const viewer of riders.values()) if (viewer.near.delete(rider.id)) tell(viewer, ['g', [rider.id]]);
  }

  function chooseNear(now: number) {
    nearAt = now;
    const placed = [...riders.values()].filter((rider) => rider.row !== null);
    const at = (rider: Rider<C>) => rider.row![1] + (rider.row![5] ? 0 : (rider.row![2] * Math.min(5000, Math.max(0, now - rider.row![4]))) / 1000);
    const places = new Map(placed.map((rider) => [rider, at(rider)]));
    const active = placed.filter((rider) => !longPaused(rider, now));
    for (const viewer of placed) {
      if (viewer.connection === null) continue;
      const from = places.get(viewer)!;
      const shown = active
        .filter((rider) => rider !== viewer)
        .map((rider) => ({ rider, away: Math.abs(lapGap(from, places.get(rider)!, viewer.lapM)) - (viewer.near.has(rider.id) ? KEEP_M : 0) }))
        .sort((a, b) => a.away - b.away)
        .slice(0, NEAREST)
        .map(({ rider }) => rider);
      // The group is always shown, however far off or long paused.
      for (const id of groups.get(viewer.id)?.members ?? []) {
        const rider = byId.get(id);
        if (rider?.row && rider !== viewer && !shown.includes(rider)) shown.push(rider);
      }
      const keep = new Set(shown.map((rider) => rider.id));
      const gone = [...viewer.near.keys()].filter((id) => !keep.has(id));
      for (const id of gone) viewer.near.delete(id);
      const added = shown.filter((rider) => !viewer.near.has(rider.id));
      for (const rider of added) viewer.near.set(rider.id, -1);
      if (gone.length) tell(viewer, ['g', gone]);
      if (added.length) tell(viewer, ['i', added.map((rider): [number, string, RiderLook] => [rider.id, rider.name, rider.look])]);
    }
  }

  return {
    /** Adds a connection. The same rider's older connection gives way. Returns what to remember with the socket. */
    join(connection: C, { rider: key, name, lapM, look, id }: Omit<Member, 'id'> & { id?: number }, now: number): Member {
      const old = riders.get(key);
      if (old?.connection != null && old.connection !== connection) io.close(old.connection, CLOSE.replaced);
      // A rider keeps their number, and with it their group, over a reconnect.
      const taken = old?.id ?? (id !== undefined && !byId.has(id) ? id : newId());
      const rider: Rider<C> = {
        rider: key, name, id: taken, lapM, look: readLook(look), connection, row: old?.row ?? null, version: old?.version ?? 0,
        heardAt: old?.heardAt ?? now, pausedSince: old?.pausedSince ?? null, near: new Map(), toldCount: -1, budget: BURST, budgetAt: now,
        chat: old?.chat ?? chatBudget(CHAT_BURST, CHAT_EVERY_MS),
      };
      riders.set(key, rider);
      byId.set(taken, rider);
      nearAt = -Infinity;
      tell(rider, ['s', taken]);
      const group = groups.get(taken);
      tell(rider, group ? ['t', group.members, group.key] : ['t', []]);
      tell(rider, ['h', said.map((message) => chatRow(message, rider))]);
      for (const [askerId, { to }] of asks) {
        const asker = byId.get(askerId);
        if (to === taken && asker) tell(rider, ['k', askerId, asker.name]);
      }
      return { rider: key, name, id: taken, lapM, look: rider.look };
    },

    /** Handles one message. Returns whether others have something new to hear. */
    message(connection: C, key: string, text: unknown, now: number): boolean {
      const rider = riders.get(key);
      if (!rider || rider.connection !== connection) return false;
      rider.budget = Math.min(BURST, rider.budget + ((now - rider.budgetAt) / 1000) * RATE) - 1;
      rider.budgetAt = now;
      rider.heardAt = now;
      const message = parseClientMessage(text);
      if (!message || rider.budget < 0) {
        io.close(connection, CLOSE.misuse);
        remove(rider, now);
        return true;
      }
      if (message[0] === 'p') { tell(rider, ['q', message[1], now]); return false; }
      expire(now);
      if (message[0] === 'w') { speak(rider, message[1], now); return false; }
      if (message[0] === 'd') { unsay(rider, message[1]); return false; }
      if (message[0] === 'j') { ask(rider, message[1], now); return true; }
      if (message[0] === 'a') { answer(rider, message[1], message[2] === 1, now); return true; }
      if (message[0] === 'l') {
        if (groups.has(rider.id)) leave(rider.id); else { unwait(rider.id); tell(rider, ['t', []]); }
        return true;
      }
      if (message[0] === 'c') { cool(rider.id, now); withdraw(rider.id); return true; }
      if (message[0] === 'm') { rejoin(rider, message[1], message[2], now); return true; }
      const [, distanceM, speedMps, accelMps2, atMs, paused, watts, hop] = message;
      const isNew = rider.row === null;
      // A wrong clock may not place the rider in the future or far back.
      rider.row = [rider.id, distanceM, speedMps, accelMps2, Math.min(now, Math.max(now - 5000, atMs)), paused, watts, hop];
      rider.version = ++version;
      rider.pausedSince = paused || speedMps < STILL_MPS ? rider.pausedSince ?? now : null;
      if (isNew) nearAt = -Infinity;
      return true;
    },

    /** A closed connection. `left` when the rider chose to go: they disappear at once. */
    disconnect(connection: C, key: string, left: boolean, now: number) {
      const rider = riders.get(key);
      if (!rider || rider.connection !== connection) return;
      if (left || rider.row === null) remove(rider, now);
      else rider.connection = null;
    },

    /** Settles what has run out and tells every rider what changed around them. */
    flush(now: number) {
      for (const rider of [...riders.values()]) {
        // An open connection that says nothing for longer is dead too, such as a laptop that went to sleep.
        if (now - rider.heardAt < (rider.connection === null ? GRACE_MS : GRACE_MS * 2)) continue;
        if (rider.connection !== null) io.close(rider.connection, CLOSE.silent);
        remove(rider, now, now + HOLD_MS);
      }
      expire(now);
      if (now - nearAt >= NEAR_EVERY_MS) chooseNear(now);
      const riding = list(now).length;
      for (const viewer of riders.values()) {
        if (viewer.connection === null) continue;
        const rows: Row[] = [];
        for (const [id, seen] of viewer.near) {
          const rider = byId.get(id);
          if (!rider?.row || rider.version === seen) continue;
          rows.push(rider.row);
          viewer.near.set(id, rider.version);
        }
        if (rows.length) tell(viewer, ['r', rows]);
        if (viewer.toldCount !== riding) { viewer.toldCount = riding; tell(viewer, ['n', riding]); }
      }
    },

    /** When the next request or wait runs out, so the owner can flush then even if nobody says anything. */
    nextDue: (): number | null => {
      const due = [...asks.values(), ...waiting.values()].map((one) => one.expiresAt);
      return due.length ? Math.min(...due) : null;
    },
    /** Who rides now. */
    list,
    count: (now: number) => list(now).length,
    get size() { return riders.size; },
  };
}
