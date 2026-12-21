/**
 * A ride's connection to its course room. It only ever reads the ride: it is told where the rider is and answers
 * with who is around. Every failure ends in "nobody around" and another attempt later, never in an error thrown
 * at the ride.
 */
import { createMotionReporter, createRemoteTrack, type OwnPosition, type RemoteTrack } from './motion.ts';
import { CLOSE, SUBPROTOCOL, motionRow, rowMotion, type ServerMessage } from './protocol.ts';

type Socket = Pick<WebSocket, 'send' | 'close' | 'readyState'> & {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
};

export type TogetherState = 'connecting' | 'online' | 'offline' | 'replaced' | 'stopped';
export type OtherRider = { id: number; name: string; watts: number | null; track: RemoteTrack };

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
  const reporter = createMotionReporter();
  const riders = new Map<number, OtherRider>();
  const names = new Map<number, string>();

  const serverNow = () => now() + (offset ?? 0);
  const ended = () => state === 'stopped' || state === 'replaced';
  function set(next: TogetherState) { if (state !== next) { state = next; onChange?.(); } }

  function drop(code?: number) {
    const old = socket;
    socket = null;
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
    let pass: Awaited<ReturnType<Options['getTicket']>>;
    try { pass = await getTicket(); } catch { again(); return; }
    if (ended()) return;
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
      if (code === CLOSE.replaced) { drop(); riders.clear(); set('replaced'); return; }
      again();
    };
  }

  function ping() {
    pingAt = now();
    pings++;
    socket?.send(JSON.stringify(['p', pingAt]));
  }

  function keepOnly(near: ReadonlyMap<number, string>) {
    introduced = true;
    for (const [id, rider] of riders) if (near.get(id) !== rider.name) { riders.delete(id); names.delete(id); }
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
        if (!introduced) keepOnly(new Map(message[1]));
        for (const [id, name] of message[1]) names.set(id, name);
        return;
      case 'g': for (const id of message[1]) { riders.delete(id); names.delete(id); } break;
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
            riders.set(id, { id, name: names.get(id) ?? 'Rider', watts, track: createRemoteTrack(motion) });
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
    if (motion) socket.send(JSON.stringify(['u', ...motionRow(motion, own.watts)]));
  }

  function stop() {
    if (retry) clearTimeout(retry);
    retry = null;
    drop(1000);
    riders.clear();
    set(state === 'replaced' ? 'replaced' : 'stopped');
  }

  void connect();

  return {
    /** Tells the room where the rider is. Call it several times a second; it sends only what others need. */
    update(position: OwnPosition & { watts: number | null }) {
      own = position;
      if (ended() || !socket) return;
      const t = now();
      if (socket.readyState !== OPEN) { if (t - openedAt > CONNECT_TIMEOUT_MS) again(); return; }
      if (t - heardAt > SILENT_MS) { again(); return; }
      if (t - pingAt >= (pings < 6 ? SYNC_FIRST_MS : SYNC_EVERY_MS)) ping();
      report();
    },
    /** The network came back: don't wait out the pause. */
    online() { if (retry) { clearTimeout(retry); retry = null; attempts = 0; void connect(); } },
    /** Leave at once: others stop seeing the rider. */
    stop,
    get state() { return state; },
    /** The nearest others. Ask each track where it is at `serverNow()`. */
    get riders(): ReadonlyMap<number, OtherRider> { return offset === null ? nobody : riders; },
    /** How many ride this course now, this rider included. */
    get riding() { return riding; },
    serverNow,
  };
}

export type Together = ReturnType<typeof createTogether>;
