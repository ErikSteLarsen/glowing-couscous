'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createTogether, type Together, type TogetherState } from '@/lib/ride-together/client';
import { lapGap } from '@/lib/ride-together/room';
import type { TogetherMode } from '@/lib/ride-together/display';
import type { TogetherSettings } from '@/lib/ride-together/settings';
import { followRecorder } from '@/lib/ride/course-follow';
import { rideNow } from '@/lib/ride/ride-clock';
import { DEFAULT_COURSE_ID, courseForRide, createRiderState, lapDistance, type CourseId, type RiderState } from '@/lib/ride/virtual-course';
import type { RideReading, RideRecording } from '@/lib/ride/recorder';
import { unpoweredSeconds } from '@/lib/ride/recorder';

export type NearbyRider = {
  id: number;
  name: string;
  watts: number | null;
  paused: boolean;
  /** Metres ahead on the course, negative behind. */
  gapM: number;
  /** Position on the lap, 0 to 1. */
  lap: number;
};

/** What the course view needs to show others. */
export type RideTogether = {
  link: Together;
  state: TogetherState;
  riding: number;
  /** Nearest first, refreshed once a second. */
  nearby: NearbyRider[];
  mode: TogetherMode;
  setMode: (mode: TogetherMode) => void;
  /** Leaves for the rest of this ride. */
  ridePrivately: () => void;
};

const MODE_KEY = 'tempo.ride.togetherMode';
const COUNTS_EVERY_MS = 15_000;
/** Without news for this long a rider is no longer drawn. */
export const LOST_MS = 8000;

function readMode(): TogetherMode {
  try { return localStorage.getItem(MODE_KEY) === 'together' ? 'together' : 'true'; } catch { return 'true'; }
}

type Overview = { settings: TogetherSettings; riding: Partial<Record<CourseId, number>> };

/** The rider's choices and how many ride each course, while the setup is open. Null when riding together isn't available. */
export function useTogetherOverview(watching: boolean) {
  const [overview, setOverview] = useState<Overview | null>(null);
  useEffect(() => {
    let gone = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch('/api/ride-together');
        const body = await response.json() as Partial<Overview> & { available?: boolean };
        if (!gone && response.ok && body.available && body.settings) setOverview({ settings: body.settings, riding: body.riding ?? {} });
      } catch { /* The ride works without it. */ }
    };
    void load();
    const timer = watching ? setInterval(load, COUNTS_EVERY_MS) : undefined;
    return () => { gone = true; clearInterval(timer); };
  }, [watching]);
  /** Returns an error to show, or null once saved. */
  const save = useCallback(async (settings: TogetherSettings): Promise<string | null> => {
    try {
      const response = await fetch('/api/ride-together', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
      const body = await response.json() as { settings?: TogetherSettings; error?: string };
      if (!response.ok || !body.settings) return body.error ?? 'Could not save. Try again.';
      setOverview((current) => current && { ...current, settings: body.settings! });
      return null;
    } catch {
      return 'Could not reach TempoBuilder. Try again.';
    }
  }, []);
  return { overview, save };
}

/** Connects a running ride to the others on its course. Reads the ride and never changes it. */
export function useRideTogether({ recording, live, on, sharePower }: { recording: RideRecording; live: RideReading; on: boolean; sharePower: boolean }): RideTogether | null {
  const { id, revision } = recording.course ?? { id: DEFAULT_COURSE_ID };
  const [link, setLink] = useState<Together | null>(null);
  const [isPrivate, setPrivate] = useState(false);
  const [seen, setSeen] = useState<{ state: TogetherState; riding: number; nearby: NearbyRider[] }>({ state: 'connecting', riding: 0, nearby: [] });
  const [mode, setModeState] = useState<TogetherMode>(readMode);
  const own = useRef<{ link: Together; state: RiderState; atMs: number } | null>(null);
  const connected = on && !isPrivate && recording.course !== undefined;

  useEffect(() => {
    if (!connected) return;
    const next = createTogether({
      now: rideNow,
      getTicket: async () => {
        const response = await fetch('/api/ride-together/ticket', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ course: id, revision }) });
        if (response.status === 403 || response.status === 401) return null;
        if (!response.ok) throw new Error('No pass');
        return await response.json() as { url: string; ticket: string };
      },
    });
    const back = () => next.online();
    const refresh = setInterval(() => {
      const course = courseForRide({ id, revision });
      const now = next.serverNow();
      const from = own.current?.link === next ? own.current.state.distanceM : null;
      const nearby = from === null ? [] : [...next.riders.values()].filter(({ track }) => track.ageMs(now) < LOST_MS).map(({ id: riderId, name, watts, track }) => {
        const at = track.distanceAt(now);
        return { id: riderId, name, watts, paused: track.paused, gapM: lapGap(from, at, course.lengthM), lap: lapDistance(at, course) / course.lengthM };
      }).sort((a, b) => Math.abs(a.gapM) - Math.abs(b.gapM));
      setSeen({ state: next.state, riding: next.riding, nearby });
    }, 1000);
    window.addEventListener('online', back);
    setLink(next);
    return () => {
      clearInterval(refresh);
      window.removeEventListener('online', back);
      next.stop();
      setLink(null);
    };
  }, [connected, id, revision]);

  // Everyone sees the rider where the rider sees themselves: on the same bike model the course view follows.
  useEffect(() => {
    if (!link || !recording.course) return;
    const { speedMps, riderKg } = recording.course;
    const { distanceMeters, lastTickAtMs } = recording;
    const now = rideNow();
    const paused = recording.status !== 'running' || lastTickAtMs === null;
    const distanceM = distanceMeters + (paused ? 0 : speedMps * Math.min(1.5, Math.max(0, (now - lastTickAtMs) / 1000)));
    if (own.current?.link !== link) own.current = { link, state: createRiderState(distanceM, speedMps), atMs: now };
    const { state, atMs } = own.current;
    own.current.atMs = now;
    followRecorder(state, {
      distanceM, speedMps, holding: paused, paused, riderKg, unpoweredSec: unpoweredSeconds(recording.samples), powerWatts: live.powerWatts,
    }, Math.min(1, Math.max(0, (now - atMs) / 1000)), courseForRide(recording.course));
    link.update({ distanceM: state.distanceM, speedMps: paused ? 0 : state.speedMps, paused, watts: sharePower ? live.powerWatts : null });
  }, [link, live, recording, sharePower]);

  const setMode = useCallback((next: TogetherMode) => {
    setModeState(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* preference only */ }
  }, []);
  const ridePrivately = useCallback(() => setPrivate(true), []);
  return link && connected ? { link, ...seen, mode, setMode, ridePrivately } : null;
}
