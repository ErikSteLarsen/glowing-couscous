/** The messages between a ride and its course room. Short arrays, because they are sent many times a second. */
import type { Motion } from './motion.ts';

/** Names the protocol in the WebSocket handshake; the ticket travels beside it, never in the address. */
export const SUBPROTOCOL = 'ride-together.1';
/** The most other riders one rider is shown. */
export const NEAREST = 20;
export const MAX_MESSAGE_BYTES = 256;

export const CLOSE = {
  /** The same rider opened the ride elsewhere; this page gives way for good. */
  replaced: 4001,
  /** Nothing was heard for too long; connecting again is fine. */
  silent: 4002,
  misuse: 4008,
} as const;

type MotionRow = [distanceM: number, speedMps: number, accelMps2: number, atMs: number, paused: 0 | 1, watts: number | null];

export type ClientMessage =
  | ['u', ...MotionRow]
  | ['p', sentAt: number];

export type ServerMessage =
  /** Riders whose movement changed. */
  | ['r', Array<[id: number, ...MotionRow]>]
  /** Riders now among the nearest, before their first movement. */
  | ['i', Array<[id: number, name: string]>]
  /** Riders no longer shown. */
  | ['g', number[]]
  /** How many ride this course now, this rider included. */
  | ['n', number]
  | ['q', sentAt: number, serverMs: number];

const round = (value: number, by: number) => Math.round(value * by) / by;

export function motionRow(motion: Motion, watts: number | null): MotionRow {
  return [round(motion.distanceM, 100), round(motion.speedMps, 1000), round(motion.accelMps2, 1000), Math.round(motion.atMs), motion.paused ? 1 : 0, watts === null ? null : Math.round(watts)];
}

export function rowMotion(row: MotionRow): { motion: Motion; watts: number | null } {
  const [distanceM, speedMps, accelMps2, atMs, paused, watts] = row;
  return { motion: { distanceM, speedMps, accelMps2, atMs, paused: paused === 1 }, watts };
}

const inRange = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;

/** Reads a rider's message; null when it isn't one. The room trusts nothing it is sent. */
export function parseClientMessage(text: unknown): ClientMessage | null {
  if (typeof text !== 'string' || text.length > MAX_MESSAGE_BYTES) return null;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return null; }
  if (!Array.isArray(value)) return null;
  if (value[0] === 'p') return value.length === 2 && inRange(value[1], 0, 1e15) ? ['p', value[1]] : null;
  if (value[0] !== 'u' || value.length !== 7) return null;
  const [, distanceM, speedMps, accelMps2, atMs, paused, watts] = value as unknown[];
  if (!inRange(distanceM, 0, 5e6) || !inRange(speedMps, 0, 45) || !inRange(accelMps2, -5, 5) || !inRange(atMs, 0, 1e15)) return null;
  if (paused !== 0 && paused !== 1) return null;
  if (watts !== null && !inRange(watts, 0, 3000)) return null;
  return ['u', distanceM, speedMps, accelMps2, atMs, paused, watts];
}
