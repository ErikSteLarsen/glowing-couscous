import { DurableObject } from 'cloudflare:workers';
import { SUBPROTOCOL } from '../lib/ride-together/protocol.ts';
import { GRACE_MS, createRoom, type Member } from '../lib/ride-together/room.ts';
import { readRiding, readTicket, type Ticket } from '../lib/ride-together/ticket.ts';

type Env = { ROOMS: DurableObjectNamespace<CourseRoom>; RIDE_TOGETHER_SECRET: string };

/** Changes that arrive together go out together. The first one after a quiet moment goes at once. */
const FLUSH_MS = 60;
const ROOM = /^[a-z]{1,20}\.\d{1,3}$/;

/** Everyone riding one course. State lives in memory; a socket remembers only who it belongs to. */
export class CourseRoom extends DurableObject<Env> {
  room = createRoom<WebSocket>({
    send: (socket, message) => { try { socket.send(message); } catch { /* closing */ } },
    close: (socket, code) => {
      // A socket that was given up must not be restored as a rider later.
      try { socket.serializeAttachment(null); socket.close(code); } catch { /* closed */ }
    },
  });
  timer: ReturnType<typeof setTimeout> | null = null;
  soon = false;
  flushedAt = 0;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    for (const socket of ctx.getWebSockets()) {
      const member = socket.deserializeAttachment() as Member | null;
      if (member) this.room.join(socket, member, Date.now());
    }
    // Restored riders are looked after even if none of them says anything.
    if (this.room.size) this.flushSoon();
  }

  async fetch(request: Request) {
    const ticket = JSON.parse(request.headers.get('x-ticket')!) as Ticket;
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(this.room.join(server, ticket, Date.now()));
    this.flushSoon();
    return new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': SUBPROTOCOL } });
  }

  async riding() { const riders = this.room.list(Date.now()); return { count: riders.length, riders }; }

  webSocketMessage(socket: WebSocket, message: string | ArrayBuffer) {
    const member = socket.deserializeAttachment() as Member | null;
    if (!member) return;
    const { rider } = member;
    if (this.room.message(socket, rider, message, Date.now())) this.flushSoon();
  }

  webSocketClose(socket: WebSocket, code: number) {
    const member = socket.deserializeAttachment() as Member | null;
    if (member) this.room.disconnect(socket, member.rider, code === 1000, Date.now());
    try { socket.close(); } catch { /* closed */ }
    this.flushSoon();
  }

  flushSoon() {
    if (this.soon) return;
    // An empty room has nobody to tell and may sleep.
    if (!this.room.size) {
      if (this.timer !== null) clearTimeout(this.timer);
      this.timer = null;
      return;
    }
    this.soon = true;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), Math.max(0, this.flushedAt + FLUSH_MS - Date.now()));
  }

  flush() {
    this.soon = false;
    this.flushedAt = Date.now();
    this.room.flush(this.flushedAt);
    // Look again later so a rider who dropped out silently is removed, and sooner when an ask runs out.
    const due = this.room.nextDue() ?? Infinity;
    this.timer = this.room.size ? setTimeout(() => this.flush(), Math.max(0, Math.min(GRACE_MS / 4, due - Date.now()))) : null;
  }
}

/** Riders are in Europe, so their rooms start there. */
const roomStub = (env: Env, room: string) => env.ROOMS.getByName(room, { locationHint: 'weur' });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Tempo's server asks how many ride each course; browsers never call this directly.
    if (url.pathname === '/riding') {
      const asked = await readRiding(env.RIDE_TOGETHER_SECRET, request.headers.get('authorization') ?? '', Date.now());
      if (!asked) return new Response(null, { status: 403 });
      const rooms = asked.rooms.filter((room) => ROOM.test(room)).slice(0, 20);
      const riding = await Promise.all(rooms.map((room) => roomStub(env, room).riding()));
      return Response.json(Object.fromEntries(rooms.map((room, i) => [room, riding[i]])));
    }
    if (url.pathname !== '/ride' || request.headers.get('upgrade') !== 'websocket') return new Response(null, { status: 404 });
    const [protocol, token] = (request.headers.get('sec-websocket-protocol') ?? '').split(',').map((part) => part.trim());
    const ticket = protocol === SUBPROTOCOL && token ? await readTicket(env.RIDE_TOGETHER_SECRET, token, Date.now()) : null;
    if (!ticket || !ROOM.test(ticket.room)) return new Response(null, { status: 403 });
    const headers = new Headers(request.headers);
    headers.set('x-ticket', JSON.stringify(ticket).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`));
    return roomStub(env, ticket.room).fetch(new Request(request, { headers }));
  },
} satisfies ExportedHandler<Env>;
