'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createTogether, type Together, type TogetherState } from '@/lib/ride-together/client';
import { lapGap } from '@/lib/ride-together/room';
import { ASK_MS } from '@/lib/ride-together/protocol';
import type { TogetherSettings } from '@/lib/ride-together/settings';
import { followRecorder } from '@/lib/ride/course-follow';
import { rideNow } from '@/lib/ride/ride-clock';
import { DEFAULT_COURSE_ID, courseForRide, createRiderState, lapDistance, type CourseId, type RiderState } from '@/lib/ride/virtual-course';
import { roadM, shiftRoad, unpoweredSeconds, type RideReading, type RideRecording } from '@/lib/ride/recorder';
import { groupShift, joined } from './follow-group';
import { saveTogetherSettings } from './OnlineChoice';

export type RiderRef = { id: number; name: string };

export type NearbyRider = RiderRef & {
  watts: number | null;
  paused: boolean;
  /** Metres ahead on the course, negative behind. */
  gapM: number;
  /** Position on the lap, 0 to 1. */
  lap: number;
};

/** Someone asking to ride along. `until` is when the request is over, in `Date.now()` time. */
export type Ask = RiderRef & { until: number };

type Seen = {
  state: TogetherState;
  riding: number;
  /** Nearest first, refreshed once a second. */
  nearby: NearbyRider[];
  ownId: number | null;
  /** The rider's group, leader first; empty without one. */
  group: readonly number[];
  asks: readonly Ask[];
  asking: RiderRef | null;
  failed: Together['failed'];
};

/** What the ride screen needs to show others and ride with them. */
export type RideTogether = Seen & {
  link: Together;
  ask: (id: number, name: string) => void;
  cancelAsk: () => void;
  answer: (id: number, yes: boolean) => void;
  leaveGroup: () => void;
  dismissFailed: () => void;
  /** Leaves for the rest of this ride. */
  goOffline: () => void;
};

/** Applies the group's move for this second to the ride; returns it unchanged when there is none. */
export type GroupFollow = (recording: RideRecording) => RideRecording;

const COUNTS_EVERY_MS = 15_000;
const SETTINGS_EVERY_MS = 60_000;
const REQUEST_TIMEOUT_MS = 10_000;
/** Without news for this long a rider is no longer drawn. */
export const LOST_MS = 8000;
const HOPS = 1000;

const unseen: Seen = { state: 'connecting', riding: 0, nearby: [], ownId: null, group: [], asks: [], asking: null, failed: null };

export type CourseRiding = { count: number; riders: RiderRef[] };
export type Riding = Partial<Record<CourseId, CourseRiding>>;
type Overview = { settings: TogetherSettings; riding: Riding };

/**
 * The rider's choices and who rides each course. Null until it has loaded, and where riding together isn't
 * available. The setup refreshes often. A ride only retries a first load and, while Online, looks now and then for a
 * choice of Offline made on another device; an Offline rider's ride asks nothing.
 */
export function useTogetherOverview(phase: 'setup' | 'ride' | 'done') {
  const [overview, setOverview] = useState<Overview | null>(null);
  const latest = useRef<Overview | null>(null);
  const unavailable = useRef(false);
  /** A look that started before a save must not undo it. */
  const saves = useRef(0);
  const keep = useCallback((next: Overview) => {
    latest.current = next;
    setOverview(next);
  }, []);
  useEffect(() => {
    if (phase === 'done' || unavailable.current) return;
    let gone = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      if (gone || unavailable.current) return;
      const known = latest.current;
      if (phase === 'setup' || !known) timer = setTimeout(load, COUNTS_EVERY_MS);
      else if (known.settings.enabled) timer = setTimeout(load, SETTINGS_EVERY_MS);
    };
    const load = async () => {
      // A ride goes on in a hidden window, so it keeps looking there too.
      if (phase === 'ride' || !document.hidden) {
        const before = saves.current;
        try {
          const response = await fetch('/api/ride-together', { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
          const body = await response.json() as Partial<Overview> & { available?: boolean };
          if (response.ok && body.available === false) unavailable.current = true;
          else if (!gone && before === saves.current && response.ok && body.settings) keep({ settings: body.settings, riding: body.riding ?? {} });
        } catch { /* The ride works without it. */ }
      }
      schedule();
    };
    if (phase === 'setup' || !latest.current) void load();
    else schedule();
    return () => { gone = true; clearTimeout(timer); };
  }, [keep, phase]);
  /** Returns an error to show, or null once saved. */
  const save = useCallback(async (settings: TogetherSettings): Promise<string | null> => {
    const error = await saveTogetherSettings(settings);
    if (error !== null) return error;
    saves.current += 1;
    if (latest.current) keep({ ...latest.current, settings });
    // Going online is what lets the server name who rides where.
    try {
      const body = await (await fetch('/api/ride-together')).json() as Partial<Overview>;
      if (body.settings) keep({ settings: body.settings, riding: body.riding ?? {} });
    } catch { /* The next look brings it. */ }
    return null;
  }, [keep]);
  return { overview, save };
}

/** Connects a running ride to the others on its course, and keeps it with its group. */
export function useRideTogether({ recording, live, on, sharePower, join, onJoinSent, followRef, onArrive }: {
  recording: RideRecording;
  live: RideReading;
  on: boolean;
  sharePower: boolean;
  /** Someone chosen before the start, to ask as soon as the ride is live. */
  join: RiderRef | null;
  onJoinSent: () => void;
  /** Filled in while connected; the ride applies it with each new recorded second. */
  followRef: RefObject<GroupFollow | null>;
  /** The rider was just let into a group: apply the follow now rather than with the next second. */
  onArrive: () => void;
}): RideTogether | null {
  const { id, revision } = recording.course ?? { id: DEFAULT_COURSE_ID };
  const [link, setLink] = useState<Together | null>(null);
  /** The start of the ride the rider went offline for. */
  const [offlineFor, setOfflineFor] = useState<number | null>(null);
  const [seen, setSeen] = useState<Seen>(unseen);
  const own = useRef<{ link: Together; state: RiderState; atMs: number } | null>(null);
  const glide = useRef<{ metres: number; atMs: number } | null>(null);
  const hops = useRef(0);
  /** Who was asked and hasn't answered, and whether a yes still has to move the rider. */
  const asked = useRef<number | null>(null);
  const arriving = useRef(false);
  const deadlines = useRef(new Map<number, number>());
  const publish = useRef<(everything: boolean) => void>(() => undefined);
  const callbacks = useRef({ join, onJoinSent, onArrive });
  useEffect(() => { callbacks.current = { join, onJoinSent, onArrive }; });
  const connected = on && offlineFor !== recording.startedAtMs && recording.course !== undefined;

  useEffect(() => {
    if (!connected) return;
    let shown = '';
    let next: Together | null = null;
    const look = (everything: boolean) => {
      if (!next) return;
      const { state, riding, ownId, group, asking, failed } = next;
      const waiting = deadlines.current;
      for (const askId of [...waiting.keys()]) if (!next.asks.some((entry) => entry.id === askId)) waiting.delete(askId);
      const asks = next.asks.map((entry) => {
        const until = waiting.get(entry.id) ?? Date.now() + ASK_MS;
        waiting.set(entry.id, until);
        return { id: entry.id, name: entry.name, until };
      });
      // Requests, the group and the connection show at once; where others are, once a second. Without a
      // connection there is no group or gap to show: the last ones heard of are stale.
      const online = state === 'online';
      const events = { state, ownId, group: online ? [...group] : [], asks, asking, failed, ...(online ? {} : { nearby: [] }) };
      const key = JSON.stringify(events);
      if (!everything) {
        if (key === shown) return;
        shown = key;
        setSeen((current) => ({ ...current, ...events }));
        return;
      }
      shown = key;
      const course = courseForRide({ id, revision });
      const now = next.serverNow();
      const from = online && own.current?.link === next ? own.current.state.distanceM : null;
      const nearby = from === null ? [] : [...next.riders.values()].filter(({ track }) => track.ageMs(now) < LOST_MS).map(({ id: riderId, name, watts, track }) => {
        const at = track.distanceAt(now);
        return { id: riderId, name, watts, paused: track.paused, gapM: lapGap(from, at, course.lengthM), lap: lapDistance(at, course) / course.lengthM };
      }).sort((a, b) => Math.abs(a.gapM) - Math.abs(b.gapM));
      const latest = { ...events, riding, nearby };
      setSeen((current) => (JSON.stringify(current) === JSON.stringify(latest) ? current : latest));
    };
    const watch = (everything: boolean) => {
      if (!next) return;
      if (next.asking) asked.current = next.asking.id;
      else if (asked.current !== null) {
        // The request is settled: a yes comes together with the group, anything else moves nobody.
        if (joined(asked.current, next.group, next.ownId)) arriving.current = true;
        asked.current = null;
      }
      if (next.state === 'online' && callbacks.current.join) callbacks.current.onJoinSent();
      if (arriving.current) callbacks.current.onArrive();
      look(everything);
    };
    const created = createTogether({
      now: rideNow,
      onChange: () => watch(false),
      getTicket: async () => {
        const response = await fetch('/api/ride-together/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ course: id, revision }), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        if (response.status === 403 || response.status === 401) return null;
        if (!response.ok) throw new Error('No pass');
        return await response.json() as { url: string; ticket: string };
      },
    });
    next = created;
    publish.current = look;
    const chosen = callbacks.current.join;
    if (chosen) {
      asked.current = chosen.id;
      created.ask(chosen.id, chosen.name);
    }
    const back = () => created.online();
    const refresh = setInterval(() => watch(true), 1000);
    window.addEventListener('online', back);
    setLink(created);
    const waiting = deadlines.current;
    return () => {
      clearInterval(refresh);
      window.removeEventListener('online', back);
      next = null;
      publish.current = () => undefined;
      created.stop();
      asked.current = null;
      arriving.current = false;
      glide.current = null;
      waiting.clear();
      setLink(null);
      setSeen(unseen);
    };
  }, [connected, id, revision]);

  useEffect(() => {
    if (!link) return;
    followRef.current = (current) => {
      const { course, status, lastTickAtMs } = current;
      if (!course) return current;
      if (!link.group.length) arriving.current = false;
      const now = link.serverNow();
      const leader = link.group.length ? link.riders.get(link.group[0]) : undefined;
      const since = lastTickAtMs === null ? 0 : Math.min(1.5, Math.max(0, (rideNow() - lastTickAtMs) / 1000));
      const shift = groupShift({
        running: status === 'running' && lastTickAtMs !== null,
        online: link.state === 'online',
        ownId: link.ownId,
        group: link.group,
        arriving: arriving.current,
        own: { roadM: roadM(current) + course.speedMps * since, speedMps: course.speedMps },
        leader: leader && leader.track.ageMs(now) < LOST_MS ? { roadM: leader.track.distanceAt(now), speedMps: leader.track.speedAt(now) } : null,
        lapM: courseForRide(course).lengthM,
      });
      if (!shift) return current;
      arriving.current = false;
      if (shift.hop) {
        hops.current = (hops.current + 1) % HOPS;
        own.current = null;
        glide.current = null;
      } else glide.current = { metres: shift.metres, atMs: rideNow() };
      return shiftRoad(current, shift.metres);
    };
    return () => { followRef.current = null; };
  }, [followRef, link]);

  // Everyone sees the rider where the rider sees themselves: on the same bike model the course view follows.
  useEffect(() => {
    if (!link || !recording.course) return;
    const { speedMps, riderKg } = recording.course;
    const { lastTickAtMs } = recording;
    const now = rideNow();
    const paused = recording.status !== 'running' || lastTickAtMs === null;
    // A group's glide is in the ride at once, but covered on the road over its second.
    const gliding = glide.current;
    const done = gliding ? Math.min(1, Math.max(0, (now - gliding.atMs) / 1000)) : 1;
    const glideMps = gliding && done < 1 && !paused ? gliding.metres : 0;
    const distanceM = roadM(recording) - (gliding ? gliding.metres * (1 - done) : 0)
      + (paused ? 0 : speedMps * Math.min(1.5, Math.max(0, (now - lastTickAtMs) / 1000)));
    if (own.current?.link !== link) own.current = { link, state: createRiderState(distanceM, speedMps), atMs: now };
    const { state, atMs } = own.current;
    own.current.atMs = now;
    const dtSec = Math.min(1, Math.max(0, (now - atMs) / 1000));
    state.distanceM += glideMps * dtSec;
    followRecorder(state, {
      distanceM, speedMps, holding: paused, paused, riderKg, unpoweredSec: unpoweredSeconds(recording.samples), powerWatts: live.powerWatts,
    }, dtSec, courseForRide(recording.course));
    link.update({
      distanceM: state.distanceM, speedMps: paused ? 0 : Math.max(0, state.speedMps + glideMps), paused,
      watts: sharePower ? live.powerWatts : null, hop: hops.current,
    });
  }, [link, live, recording, sharePower]);

  const ask = useCallback((riderId: number, name: string) => {
    if (!link) return;
    asked.current = riderId;
    link.ask(riderId, name);
    publish.current(false);
  }, [link]);
  const answer = useCallback((riderId: number, yes: boolean) => {
    link?.answer(riderId, yes);
    publish.current(false);
  }, [link]);
  const cancelAsk = useCallback(() => {
    asked.current = null;
    callbacks.current.onJoinSent();
    link?.cancelAsk();
    publish.current(false);
  }, [link]);
  const leaveGroup = useCallback(() => {
    arriving.current = false;
    asked.current = null;
    link?.leaveGroup();
    publish.current(false);
  }, [link]);
  const dismissFailed = useCallback(() => {
    link?.dismissFailed();
    publish.current(false);
  }, [link]);
  const { startedAtMs } = recording;
  const goOffline = useCallback(() => setOfflineFor(startedAtMs), [startedAtMs]);

  return useMemo(
    () => (link && connected ? { link, ...seen, ask, cancelAsk, answer, leaveGroup, dismissFailed, goOffline } : null),
    [link, connected, seen, ask, cancelAsk, answer, leaveGroup, dismissFailed, goOffline],
  );
}
