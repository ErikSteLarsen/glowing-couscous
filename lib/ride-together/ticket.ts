/**
 * A short-lived signed pass into one course room. Tempo signs it for a signed-in rider and the realtime
 * service checks it, so that service never sees accounts. Runs in Node, browsers and Workers.
 */
import type { RiderLook } from '../ride/rider-look.ts';

export type Ticket = {
  /** Keeps a pass for one use from serving as the other. */
  purpose: 'ride';
  /** Course room, such as `lakeside.2`. */
  room: string;
  lapM: number;
  /** Pseudonym of the rider, so a second connection replaces the first. */
  rider: string;
  /** The name others see. */
  name: string;
  /** How others draw the rider. */
  look: RiderLook;
  expiresAt: number;
};

const encoder = new TextEncoder();
const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

const importKey = (secret: string) => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

export async function sign(secret: string, value: object): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(value)));
  const signature = await crypto.subtle.sign('HMAC', await importKey(secret), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

/** The signed value, or null when the signature is wrong or it expired. */
export async function verify<T extends { expiresAt: number }>(secret: string, token: string, nowMs: number): Promise<T | null> {
  const [body, signature, rest] = token.split('.');
  if (!body || !signature || rest !== undefined) return null;
  try {
    if (!await crypto.subtle.verify('HMAC', await importKey(secret), fromBase64Url(signature), encoder.encode(body))) return null;
    const value = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as T;
    return value.expiresAt > nowMs ? value : null;
  } catch {
    return null;
  }
}

/** Tempo's server asking who rides in these rooms. */
export type RidingPass = { purpose: 'riding'; rooms: string[]; expiresAt: number };

export async function readTicket(secret: string, token: string, nowMs: number): Promise<Ticket | null> {
  const value = await verify<Ticket>(secret, token, nowMs);
  return value?.purpose === 'ride' && typeof value.room === 'string' && typeof value.rider === 'string' && typeof value.name === 'string' && value.lapM > 0 ? value : null;
}

export async function readRiding(secret: string, token: string, nowMs: number): Promise<RidingPass | null> {
  const value = await verify<RidingPass>(secret, token, nowMs);
  return value?.purpose === 'riding' && Array.isArray(value.rooms) && value.rooms.every((room) => typeof room === 'string') ? value : null;
}
