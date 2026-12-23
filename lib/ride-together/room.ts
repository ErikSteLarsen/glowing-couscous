/**
 * One course's riders, in memory only. Decides who sees whom, who rides in which group and what each connection is
 * told. Pure apart from the callbacks; the Durable Object in `realtime/` owns sockets and timers.
 */
import { readLook, type RiderLook } from '../ride/rider-look.ts';
import { ASK_MS, CLOSE, GROUP_MAX, MAX_ID, NEAREST, parseClientMessage, type AskFailure, type ServerMessage } from './protocol.ts';

export type Member = {
  /** The rider's pseudonym from the ticket. Never sent to others. */
  rider: string;
  name: string;
  /** Number others know the rider by, in this room only. */
  id: number;
  lapM: number;
  look: RiderLook;
};

type Row = Extract<ServerMessage, ['r', unknown]>[1][number];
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
};

/** A rider whose connection dropped keeps their place this long, so a reconnect isn't seen. */
export const GRACE_MS = 12_000;
/** A longer pause no longer counts as riding. */
export const LONG_PAUSE_MS = 120_000;
/** After a no, the same rider can't be asked again for this long. */
export const COOLDOWN_MS = 60_000;
const NEAR_EVERY_MS = 1000;
/** A rider already shown counts as this much closer, so two at the edge don't keep swapping. */
const KEEP_M = 10;
/** Messages a rider may send per second, and saved up. */
const RATE = 8;
const BURST = 24;

/** Shortest way round the loop from `from` to `to`, signed. */
export function lapGap(from: number, to: number, lapM: number): number {
  const gap = (((to - from) % lapM) + lapM) % lapM;
  return gap > lapM / 2 ? gap - lapM : gap;
}

const randomId = () => crypto.getRandomValues(new Uint32Array(1))[0] >>> 1;

export function createRoom<C>(io: { send: (connection: C, message: string) => void; close: (connection: C, code: number) => void; random?: () => number }) {
  const random = io.random ?? randomId;
  const riders = new Map<string, Rider<C>>();
  const byId = new Map<number, Rider<C>>();
  /** Members of one group share one list, leader first. */
  const groups = new Map<number, number[]>();
  /** Open requests by who asks: one each. */
  const asks = new Map<number, { to: number; expiresAt: number }>();
  /** Declined pairs, by pseudonym so a reconnect doesn't clear them. */
  const declined = new Map<string, number>();
  let version = 0;
  let nearAt = -Infinity;

  const tell = (rider: Rider<C> | undefined, message: ServerMessage) => { if (rider && rider.connection !== null) io.send(rider.connection, JSON.stringify(message)); };
  const longPaused = (rider: Rider<C>, now: number) => rider.pausedSince !== null && now - rider.pausedSince >= LONG_PAUSE_MS;
  const isRiding = (rider: Rider<C>, now: number) => rider.row !== null && now - rider.heardAt < GRACE_MS && !longPaused(rider, now);
  const list = (now: number) => [...riders.values()].filter((rider) => isRiding(rider, now)).map(({ id, name }) => ({ id, name }));
  const pair = (asker: Rider<C>, asked: Rider<C>) => `${asker.rider}>${asked.rider}`;

  function newId() {
    let id = 0;
    while (id < 1 || id > MAX_ID || byId.has(id)) id = random();
    return id;
  }

  function tellGroup(members: number[]) {
    for (const id of members) tell(byId.get(id), ['t', members]);
  }

  /** Ends a request without an answer to the one who asked. */
  function withdraw(askerId: number) {
    const ask = asks.get(askerId);
    if (!ask) return;
    asks.delete(askerId);
    tell(byId.get(ask.to), ['k0', askerId]);
  }

  function fail(askerId: number, reason: AskFailure) {
    const ask = asks.get(askerId);
    if (!ask) return;
    tell(byId.get(askerId), ['x', ask.to, reason]);
    withdraw(askerId);
  }

  function decline(askerId: number, reason: 'no' | 'late', now: number) {
    const ask = asks.get(askerId);
    const asker = byId.get(askerId), asked = ask && byId.get(ask.to);
    if (asker && asked) declined.set(pair(asker, asked), now + COOLDOWN_MS);
    fail(askerId, reason);
  }

  function expire(now: number) {
    for (const [askerId, ask] of asks) if (now >= ask.expiresAt) decline(askerId, 'late', now);
    for (const [key, until] of declined) if (now >= until) declined.delete(key);
  }

  function leave(id: number) {
    const members = groups.get(id);
    if (!members) return;
    groups.delete(id);
    members.splice(members.indexOf(id), 1);
    tell(byId.get(id), ['t', []]);
    // The next in order leads; one rider alone is no group.
    if (members.length === 1) { groups.delete(members[0]); tell(byId.get(members[0]), ['t', []]); }
    else tellGroup(members);
    nearAt = -Infinity;
  }

  function ask(asker: Rider<C>, id: number, now: number) {
    const asked = byId.get(id);
    if (asked === asker) return;
    const refuse = (reason: AskFailure) => tell(asker, ['x', id, reason]);
    if (!asked) return refuse('gone');
    const members = groups.get(id);
    if (members?.includes(asker.id)) return tell(asker, ['t', members]);
    const open = asks.get(asker.id);
    // Sent again after a reconnect: the request still stands.
    if (open) return open.to === id ? undefined : refuse('busy');
    if ((declined.get(pair(asker, asked)) ?? 0) > now) return refuse('no');
    if ((members?.length ?? 0) >= GROUP_MAX) return refuse('busy');
    asks.set(asker.id, { to: id, expiresAt: now + ASK_MS });
    tell(asked, ['k', asker.id, asker.name]);
  }

  function answer(asked: Rider<C>, askerId: number, yes: boolean, now: number) {
    if (asks.get(askerId)?.to !== asked.id) return tell(asked, ['k0', askerId]);
    if (!yes) return decline(askerId, 'no', now);
    if ((groups.get(asked.id)?.length ?? 0) >= GROUP_MAX) return fail(askerId, 'busy');
    withdraw(askerId);
    leave(askerId);
    // Read after leaving: the asker's old group may have been this one's.
    const members = groups.get(asked.id) ?? [asked.id];
    members.push(askerId);
    groups.set(asked.id, members);
    groups.set(askerId, members);
    // Requests between two who now ride together are settled.
    for (const [from, { to }] of asks) if (groups.get(from) === members && groups.get(to) === members) withdraw(from);
    tellGroup(members);
    nearAt = -Infinity;
  }

  function remove(rider: Rider<C>) {
    leave(rider.id);
    withdraw(rider.id);
    for (const [askerId, { to }] of asks) if (to === rider.id) fail(askerId, 'gone');
    riders.delete(rider.rider);
    byId.delete(rider.id);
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
      for (const id of groups.get(viewer.id) ?? []) {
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
      };
      riders.set(key, rider);
      byId.set(taken, rider);
      nearAt = -Infinity;
      tell(rider, ['s', taken]);
      tell(rider, ['t', groups.get(taken) ?? []]);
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
        remove(rider);
        return true;
      }
      if (message[0] === 'p') { tell(rider, ['q', message[1], now]); return false; }
      expire(now);
      if (message[0] === 'j') { ask(rider, message[1], now); return true; }
      if (message[0] === 'a') { answer(rider, message[1], message[2] === 1, now); return true; }
      if (message[0] === 'l') {
        if (groups.has(rider.id)) leave(rider.id); else tell(rider, ['t', []]);
        return true;
      }
      const [, distanceM, speedMps, accelMps2, atMs, paused, watts, hop] = message;
      const isNew = rider.row === null;
      // A wrong clock may not place the rider in the future or far back.
      rider.row = [rider.id, distanceM, speedMps, accelMps2, Math.min(now, Math.max(now - 5000, atMs)), paused, watts, hop];
      rider.version = ++version;
      rider.pausedSince = paused ? rider.pausedSince ?? now : null;
      if (isNew) nearAt = -Infinity;
      return true;
    },

    /** A closed connection. `left` when the rider chose to go: they disappear at once. */
    disconnect(connection: C, key: string, left: boolean) {
      const rider = riders.get(key);
      if (!rider || rider.connection !== connection) return;
      if (left || rider.row === null) remove(rider);
      else rider.connection = null;
    },

    /** Settles what has run out and tells every rider what changed around them. */
    flush(now: number) {
      for (const rider of [...riders.values()]) {
        // An open connection that says nothing for longer is dead too, such as a laptop that went to sleep.
        if (now - rider.heardAt < (rider.connection === null ? GRACE_MS : GRACE_MS * 2)) continue;
        if (rider.connection !== null) io.close(rider.connection, CLOSE.silent);
        remove(rider);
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

    /** When the next request runs out, so the owner can flush then even if nobody says anything. */
    nextDue: (): number | null => (asks.size ? Math.min(...[...asks.values()].map((ask) => ask.expiresAt)) : null),
    /** Who rides now. */
    list,
    count: (now: number) => list(now).length,
    get size() { return riders.size; },
  };
}
