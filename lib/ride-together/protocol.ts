/** The messages between a ride and its course room. Short arrays, because they are sent many times a second. */
import type { RiderLook } from '../ride/rider-look.ts';
import { cleanChat } from './chat.ts';
import type { Motion } from './motion.ts';

/** Names the protocol in the WebSocket handshake; the ticket travels beside it, never in the address. */
export const SUBPROTOCOL = 'ride-together.2';
/** The most other riders one rider is shown. */
export const NEAREST = 20;
export const MAX_MESSAGE_BYTES = 512;
/** The most riders in one group. */
export const GROUP_MAX = 20;
/** An ask with no answer by now counts as no. */
export const ASK_MS = 30_000;
/** Rider numbers are random, positive and 31 bits. */
export const MAX_ID = 0x7fff_ffff;
/** A rider's jump counter wraps after this. */
export const MAX_HOP = 999;
/** Slower than this is standing still. */
export const STILL_MPS = 0.05;
const MAX_SPEED_MPS = 45;
const MAX_WATTS = 3000;

export const CLOSE = {
  /** The same rider opened the ride elsewhere; this page gives way for good. */
  replaced: 4001,
  /** Nothing was heard for too long; connecting again is fine. */
  silent: 4002,
  misuse: 4008,
} as const;

type MotionRow = [distanceM: number, speedMps: number, accelMps2: number, atMs: number, paused: 0 | 1, watts: number | null, hop: number];

export type ClientMessage =
  | ['u', ...MotionRow]
  | ['p', sentAt: number]
  /** Ask to ride with this rider. */
  | ['j', id: number]
  /** Answer the rider who asked. */
  | ['a', id: number, yes: 0 | 1]
  /** Leave the group. */
  | ['l']
  /** Take back the open ask. */
  | ['c']
  /** This rider was in the group with this key, at this place, before the room forgot. */
  | ['m', key: number, place: number]
  /** Say this to everyone on the course. */
  | ['w', text: string]
  /** Delete one's own message. */
  | ['d', id: number];

/** `from`: the number its author rode under. `mine`: the one being told wrote it. */
export type ChatRow = [id: number, from: number, name: string, text: string, mine: 0 | 1];

/** Why an ask came to nothing. `soon`: this rider asked the same one less than a minute ago. */
export type AskFailure = 'no' | 'soon' | 'late' | 'gone' | 'busy';

export type ServerMessage =
  /** Riders whose movement changed. */
  | ['r', Array<[id: number, ...MotionRow]>]
  /** Riders now among the nearest, before their first movement. */
  | ['i', Array<[id: number, name: string, look: RiderLook]>]
  /** Riders no longer shown. */
  | ['g', number[]]
  /** How many ride this course now, this rider included. */
  | ['n', number]
  | ['q', sentAt: number, serverMs: number]
  /** This rider's own number, at join. */
  | ['s', ownId: number]
  /** Someone asks to ride with this rider. */
  | ['k', id: number, name: string]
  /** That request is over. */
  | ['k0', id: number]
  /** This rider's own request failed. */
  | ['x', id: number, reason: AskFailure]
  /** This rider's own request was withdrawn, without having failed. */
  | ['x0', id: number]
  /** The group in order, leader first, and its secret key for members only; empty when in none. */
  | ['t', ids: number[], key?: number]
  /** What was said before, oldest first; sent at every join, also when empty. */
  | ['h', ChatRow[]]
  /** Someone said something, this rider included. */
  | ['w', ...ChatRow]
  /** That message was deleted. */
  | ['d', id: number];

const round = (value: number, by: number) => Math.round(value * by) / by;

export function motionRow(motion: Motion, watts: number | null): MotionRow {
  return [
    round(motion.distanceM, 10), Math.min(MAX_SPEED_MPS, round(motion.speedMps, 100)), round(motion.accelMps2, 100), Math.round(motion.atMs),
    motion.paused ? 1 : 0, watts === null ? null : Math.min(MAX_WATTS, Math.max(0, Math.round(watts))), motion.hop,
  ];
}

export function rowMotion(row: MotionRow): { motion: Motion; watts: number | null } {
  const [distanceM, speedMps, accelMps2, atMs, paused, watts, hop] = row;
  return { motion: { distanceM, speedMps, accelMps2, atMs, paused: paused === 1, hop }, watts };
}

const inRange = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const whole = (value: unknown, min: number, max: number): value is number => inRange(value, min, max) && Number.isInteger(value);

/** Reads a rider's message; null when it isn't one. The room trusts nothing it is sent. */
export function parseClientMessage(text: unknown): ClientMessage | null {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE_BYTES) return null;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(value)) return null;
  if (value[0] === 'p') return value.length === 2 && inRange(value[1], 0, 1e15) ? ['p', value[1]] : null;
  if (value[0] === 'j') return value.length === 2 && whole(value[1], 1, MAX_ID) ? ['j', value[1]] : null;
  if (value[0] === 'a') return value.length === 3 && whole(value[1], 1, MAX_ID) && (value[2] === 0 || value[2] === 1) ? ['a', value[1], value[2]] : null;
  if (value[0] === 'l') return value.length === 1 ? ['l'] : null;
  if (value[0] === 'c') return value.length === 1 ? ['c'] : null;
  if (value[0] === 'm') return value.length === 3 && whole(value[1], 1, Number.MAX_SAFE_INTEGER) && whole(value[2], 0, GROUP_MAX - 1) ? ['m', value[1], value[2]] : null;
  if (value[0] === 'w') {
    const said = value.length === 2 && typeof value[1] === 'string' ? cleanChat(value[1]) : '';
    return said ? ['w', said] : null;
  }
  if (value[0] === 'd') return value.length === 2 && whole(value[1], 1, Number.MAX_SAFE_INTEGER) ? ['d', value[1]] : null;
  if (value[0] !== 'u' || value.length !== 8) return null;
  const [, distanceM, speedMps, accelMps2, atMs, paused, watts, hop] = value as unknown[];
  if (!whole(hop, 0, MAX_HOP)) return null;
  if (!inRange(distanceM, 0, 5e6) || !inRange(speedMps, 0, MAX_SPEED_MPS) || !inRange(accelMps2, -5, 5) || !inRange(atMs, 0, 1e15)) return null;
  if (paused !== 0 && paused !== 1) return null;
  if (watts !== null && !inRange(watts, 0, MAX_WATTS)) return null;
  return ['u', distanceM, speedMps, accelMps2, atMs, paused, watts, hop];
}
