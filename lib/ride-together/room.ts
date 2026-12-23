/**
 * One course's riders, in memory only. Decides who sees whom and what each connection is told. Pure apart from
 * the callbacks; the Durable Object in `realtime/` owns sockets and timers.
 */
import { CLOSE, NEAREST, parseClientMessage, type ServerMessage } from './protocol.ts';

export type Member = {
  /** The rider's pseudonym from the ticket. Never sent to others. */
  rider: string;
  name: string;
  /** Number others know the rider by, in this room only. */
  id: number;
  lapM: number;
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
const NEAR_EVERY_MS = 1000;
/** Messages a rider may send per second, and saved up. */
const RATE = 8;
const BURST = 24;

/** Shortest way round the loop from `from` to `to`, signed. */
export function lapGap(from: number, to: number, lapM: number): number {
  const gap = (((to - from) % lapM) + lapM) % lapM;
  return gap > lapM / 2 ? gap - lapM : gap;
}

export function createRoom<C>(io: { send: (connection: C, message: string) => void; close: (connection: C, code: number) => void }) {
  const riders = new Map<string, Rider<C>>();
  let nextId = 1;
  let version = 0;
  let nearAt = -Infinity;

  const tell = (rider: Rider<C>, message: ServerMessage) => { if (rider.connection !== null) io.send(rider.connection, JSON.stringify(message)); };
  const isRiding = (rider: Rider<C>, now: number) => rider.row !== null && now - rider.heardAt < GRACE_MS && (rider.pausedSince === null || now - rider.pausedSince < LONG_PAUSE_MS);
  const count = (now: number) => { let n = 0; for (const rider of riders.values()) if (isRiding(rider, now)) n++; return n; };

  function remove(rider: Rider<C>) {
    riders.delete(rider.rider);
    for (const viewer of riders.values()) if (viewer.near.delete(rider.id)) tell(viewer, ['g', [rider.id]]);
  }

  function chooseNear(now: number) {
    nearAt = now;
    const placed = [...riders.values()].filter((rider) => rider.row !== null);
    const at = (rider: Rider<C>) => rider.row![1] + (rider.row![5] ? 0 : (rider.row![2] * Math.min(5000, Math.max(0, now - rider.row![4]))) / 1000);
    const places = placed.map(at);
    placed.forEach((viewer, v) => {
      if (viewer.connection === null) return;
      const closest = placed
        .map((rider, i) => ({ rider, away: Math.abs(lapGap(places[v], places[i], viewer.lapM)) }))
        .filter(({ rider }) => rider !== viewer)
        .sort((a, b) => a.away - b.away)
        .slice(0, NEAREST);
      const keep = new Set(closest.map(({ rider }) => rider.id));
      const gone = [...viewer.near.keys()].filter((id) => !keep.has(id));
      for (const id of gone) viewer.near.delete(id);
      const added = closest.filter(({ rider }) => !viewer.near.has(rider.id));
      for (const { rider } of added) viewer.near.set(rider.id, -1);
      if (gone.length) tell(viewer, ['g', gone]);
      if (added.length) tell(viewer, ['i', added.map(({ rider }): [number, string] => [rider.id, rider.name])]);
    });
  }

  return {
    /** Adds a connection. The same rider's older connection gives way. Returns what to remember with the socket. */
    join(connection: C, { rider: key, name, lapM, id }: Omit<Member, 'id'> & { id?: number }, now: number): Member {
      const old = riders.get(key);
      if (old?.connection != null && old.connection !== connection) io.close(old.connection, CLOSE.replaced);
      const taken = id ?? old?.id ?? nextId;
      nextId = Math.max(nextId, taken + 1);
      const rider: Rider<C> = {
        rider: key, name, id: taken, lapM, connection, row: old?.row ?? null, version: old?.version ?? 0,
        heardAt: old?.heardAt ?? now, pausedSince: old?.pausedSince ?? null, near: new Map(), toldCount: -1, budget: BURST, budgetAt: now,
      };
      riders.set(key, rider);
      nearAt = -Infinity;
      return { rider: key, name, id: taken, lapM };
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
      const [, distanceM, speedMps, accelMps2, atMs, paused, watts] = message;
      const isNew = rider.row === null;
      // A wrong clock may not place the rider in the future or far back.
      rider.row = [rider.id, distanceM, speedMps, accelMps2, Math.min(now, Math.max(now - 5000, atMs)), paused, watts];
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

    /** Tells every rider what changed around them. */
    flush(now: number) {
      for (const rider of [...riders.values()]) {
        // An open connection that says nothing for longer is dead too, such as a laptop that went to sleep.
        if (now - rider.heardAt < (rider.connection === null ? GRACE_MS : GRACE_MS * 2)) continue;
        if (rider.connection !== null) io.close(rider.connection, CLOSE.silent);
        remove(rider);
      }
      if (now - nearAt >= NEAR_EVERY_MS) chooseNear(now);
      const byId = new Map([...riders.values()].map((rider) => [rider.id, rider]));
      const riding = count(now);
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

    count,
    get size() { return riders.size; },
  };
}
