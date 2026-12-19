'use client';

import { useEffect, useState } from 'react';
import { CourseView } from '@/components/ride/entertainment/CourseView';
import { cameras } from '@/components/ride/entertainment/course/nordic';
import { COURSES, createRiderState, step } from '@/lib/ride/virtual-course';
import type { EntertainmentRide } from '@/components/ride/entertainment/types';

const ignoreActivity = () => {};
const initial: EntertainmentRide = {
  sessionId: 1,
  userId: 0,
  status: 'running',
  obscured: false,
  reading: { powerWatts: 245, heartRateBpm: 146, cadenceRpm: 88, speedMetersPerSecond: null },
  threeSecondPowerWatts: 245,
  ftpWatts: 280,
  showHeart: true,
  showCadence: true,
  targetWatts: 245,
  ergOn: false,
  tone: 'on',
  blockLabel: 'Tempo',
  blockLeftSec: 300,
  blockNumber: 2,
  blockCount: 4,
  course: { id: 'lakeside', distanceM: 0, speedMps: 10, riderKg: 75, atMs: null },
};

// Compare Chase, Summit and Road on the same simulated ride via ?variant=1..3.
export default function Preview({ camera }: { camera: number }) {
  const [ride, setRide] = useState(initial);
  const [variant, setVariant] = useState(camera);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get('route') === 'riverside' ? 'riverside' : 'lakeside';
    const state = createRiderState(Math.max(0, Number(params.get('m')) || 0), 10);
    let active = true,
      watts = 245,
      time = 0,
      last = performance.now();
    function tick() {
      const now = performance.now();
      const dt = Math.min(1, (now - last) / 1000);
      last = now;
      if (active) {
        step(state, watts, dt, COURSES[id]);
        time += dt;
      }
      setSeconds(Math.floor(time));
      setRide({
        ...initial,
        status: active ? 'running' : 'paused',
        threeSecondPowerWatts: active ? watts : 0,
        reading: {
          ...initial.reading,
          powerWatts: active ? watts : 0,
          cadenceRpm: active && watts ? 88 + Math.round(3 * Math.sin(time * 0.6)) : 0,
          heartRateBpm: 146 + Math.round(3 * Math.sin(time * 0.25)),
        },
        course: { ...initial.course, id, ...state, atMs: active ? Date.now() : null },
      });
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'ArrowUp') watts = Math.min(900, watts + 35);
      else if (e.key === 'ArrowDown') watts = Math.max(0, watts - 35);
      else if (e.key === ' ') active = !active;
      else return;
      e.preventDefault();
      tick();
    }
    tick();
    const interval = setInterval(tick, 250);
    window.addEventListener('keydown', key);
    return () => {
      clearInterval(interval);
      window.removeEventListener('keydown', key);
    };
  }, []);
  function cycle(delta: number) {
    const index = (variant + delta + 3) % 3;
    setVariant(index);
    const url = new URL(location.href);
    url.searchParams.set('variant', String(index + 1));
    history.replaceState(null, '', url);
  }
  return (
    <main className="ride-mode flex h-dvh flex-col font-sans">
      <header className="flex items-center gap-4 px-5 py-3 text-sm">
        <strong className="text-white">TempoBuilder</strong>
        <span className="hidden sm:block">/</span>
        <span className="hidden sm:block">Nordic Pass · {COURSES[ride.course.id].name}</span>
        <span className="ml-auto text-xs uppercase tracking-widest">{ride.status === 'paused' ? 'Paused' : 'Simulation'}</span>
        <span className="ride-numeral text-xl">
          {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
        </span>
      </header>
      <div className="flex justify-around pb-2 text-white sm:hidden">
        <span>{ride.threeSecondPowerWatts} W / {ride.targetWatts} W</span>
        <span>{ride.reading.heartRateBpm} bpm</span>
        <span>{ride.reading.cadenceRpm} rpm</span>
      </div>
      <section className="min-h-0 flex-1">
        <CourseView ride={ride} trackActivity={ignoreActivity} variant={variant} />
      </section>
      <footer className="flex justify-center items-center gap-5 py-2 text-sm">
        <span className="hidden sm:block">↑ ↓ Power</span>
        <div className="flex items-center rounded-full border border-rule-strong bg-raised text-white">
          <button className="px-4 py-2" aria-label="Previous camera" onClick={() => cycle(-1)}>
            ←
          </button>
          <span className="w-24 text-center">
            {variant + 1} / 3 · {cameras[variant]}
          </span>
          <button className="px-4 py-2" aria-label="Next camera" onClick={() => cycle(1)}>
            →
          </button>
        </div>
        <span className="hidden sm:block">Space · Pause</span>
      </footer>
    </main>
  );
}
