'use client';

import { CourseWorkout } from './course/CourseWorkout';
import { PowerValue } from '@/components/PowerValue';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';

import { followRecorder } from '@/lib/ride/course-follow';
import { createRiderPose, updateRiderPose } from '@/lib/ride/rider-pose';
import { BIKE_MASS_KG, courseForRide, courseProfile, createRiderState, gradientAt, lapDistance, riderPhysics } from '@/lib/ride/virtual-course';
import { shownGap } from '@/lib/ride-together/display';
import { lapGap } from '@/lib/ride-together/room';
import { NearbyRiders } from '../together/NearbyRiders';
import { LOST_MS, type RideTogether } from '../together/use-ride-together';
import { nordicPass } from './course/nordic';
import { CourseScene } from './course/scene';
import type { EntertainmentRide, TrackActivity } from './types';

/** Live watts for the rider's pose; the recorder alone decides how far the rider gets. */
function livePower(ride: EntertainmentRide): number | null {
  if (ride.status === 'paused') return 0;
  return ride.reading.powerWatts ?? ride.threeSecondPowerWatts;
}

/**
 * Where to draw the rider: the recorder's position at its last whole second, carried forward
 * at its speed so the animation stays smooth between seconds.
 */
function positionNow(ride: EntertainmentRide, nowMs: number): number {
  const { distanceM, speedMps, atMs } = ride.course;
  if (atMs === null || ride.status === 'paused') return distanceM;
  return distanceM + speedMps * Math.min(1.5, Math.max(0, (nowMs - atMs) / 1000));
}

/** Riding this far since the view opened counts as being in the middle of the course. */
const UNDER_WAY_M = 50;
const PROFILE_POINTS = 160;
const textShadow = { textShadow: '0 1px 6px rgb(0 0 0 / 70%)' };

/** Virtual course: an animated rider on the ride's route, where the recorder's power-based distance puts them. */
export function CourseView({ ride, trackActivity, profileChart, together }: { ride: EntertainmentRide; trackActivity: TrackActivity; profileChart?: ReactNode; together: RideTogether | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const rideRef = useRef(ride);
  const togetherRef = useRef(together);
  const tagsRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<{ onRide: () => void } | null>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const distanceRef = useRef<HTMLSpanElement>(null);
  const gradientRef = useRef<HTMLSpanElement>(null);
  const markerRef = useRef<HTMLDivElement>(null);
  const profilePanelRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<SVGRectElement>(null);
  const { sessionId } = ride;
  const course = courseForRide(ride.course);

  const profile = useMemo(() => {
    const points = courseProfile(PROFILE_POINTS, course);
    const { minElevationM: min, maxElevationM: max } = course;
    // Keep gentle routes looking gentle: never stretch less than 40 m of relief to full height.
    const span = Math.max(40, max - min);
    const y = (e: number) => 92 - ((e - min) / span) * 80;
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${((p.distanceM / course.lengthM) * 1000).toFixed(1)} ${y(p.elevationM).toFixed(1)}`).join(' ');
    return { line, area: `${line} L1000 100 L0 100 Z`, y };
  }, [course]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const glCanvas = glRef.current;
    if (!canvas || !glCanvas) return;
    // A WebGL canvas cannot be reused for 2D after a failed allocation or context loss.
    let pass: ReturnType<typeof nordicPass> = null;
    let scene: CourseScene | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    const fallback = () => {
      glCanvas.style.display = 'none';
      pass?.dispose();
      pass = null;
      ctx ??= canvas.getContext('2d', { alpha: false });
      scene ??= new CourseScene(course);
    };
    // The view rides the same bike model every frame from live power, so speed changes smoothly instead of
    // once a second, and is pulled gently toward the recorder's position, which decides the ride's distance.
    // While riding, the shown position only moves forward, so a slowing rider never slides back.
    const state = createRiderState(positionNow(rideRef.current, Date.now()), rideRef.current.course.speedMps);
    const pose = createRiderPose();
    const openedAtM = state.distanceM;
    trackActivity(() => state.distanceM - openedAtM >= UNDER_WAY_M);
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedQuery.matches;
    let frame = 0;
    let onScreen = true;
    let lastFrame = performance.now();
    let lastDraw = 0;
    let lastStats = 0;

    // Paused (or before the clock runs), the rider sits exactly where the recorder has them.
    // Without power (trainer speed only), the recorder's speed carries the rider as before.
    const advance = (dtSec: number) => {
      const ride = rideRef.current;
      followRecorder(state, {
        distanceM: positionNow(ride, Date.now()),
        speedMps: ride.course.speedMps,
        holding: ride.status === 'paused' || ride.course.atMs === null,
        paused: ride.status === 'paused',
        powerWatts: livePower(ride),
        riderKg: ride.course.riderKg,
        unpoweredSec: ride.course.unpoweredSec,
      }, dtSec, course);
    };
    const shownSpeed = () => (rideRef.current.status === 'paused' ? 0 : state.speedMps);

    const writeStats = (now: number) => {
      if (now - lastStats < 250) return;
      lastStats = now;
      const gradient = gradientAt(state.distanceM, course);
      const percent = Math.round(gradient * 1000) / 10;
      if (speedRef.current) speedRef.current.textContent = (shownSpeed() * 3.6).toFixed(1);
      if (distanceRef.current) distanceRef.current.textContent = (state.distanceM / 1000).toFixed(1);
      if (gradientRef.current) {
        gradientRef.current.textContent = `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(1)}`;
      }
      const lap = lapDistance(state.distanceM, course) / course.lengthM;
      if (markerRef.current) {
        markerRef.current.style.left = `${(lap * 100).toFixed(2)}%`;
        markerRef.current.style.top = `${profile.y(course.elevationM[Math.floor(lapDistance(state.distanceM, course) / course.resolutionM)])}%`;
      }
      progressRef.current?.setAttribute('width', (lap * 1000).toFixed(1));
    };

    const others = () => {
      const { link, mode } = togetherRef.current ?? {};
      if (!link || !mode) return [];
      const now = link.serverNow();
      return [...link.riders.values()].filter(({ track }) => track.ageMs(now) < LOST_MS).map(({ id, watts, track }) => ({
        id, watts, paused: track.paused, speedMps: track.speedAt(now), gapM: shownGap(lapGap(state.distanceM, track.distanceAt(now), course.lengthM), mode),
      }));
    };
    /** Names over the nearest riders in the picture. */
    const writeTags = (tags: Array<{ id: number; x: number; y: number }>) => {
      const spans = tagsRef.current?.children ?? [];
      for (let i = 0; i < spans.length; i++) {
        const span = spans[i] as HTMLElement, tag = tags[i], name = tag && togetherRef.current?.link.riders.get(tag.id)?.name;
        span.hidden = !name;
        if (!name) continue;
        if (span.textContent !== name) span.textContent = name;
        span.style.transform = `translate(${tag.x.toFixed(1)}px, ${tag.y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    };

    const render = (now: number, dtSec: number) => {
      const current = rideRef.current;
      const power = livePower(current) ?? 0;
      const speed = shownSpeed();
      // A cadence sensor wins; otherwise the virtual gears set it.
      const sensorCadence = current.reading.cadenceRpm;
      const input = {
        distanceM: state.distanceM,
        speedMps: speed,
        powerWatts: power,
        targetWatts: current.targetWatts,
        position: pose.position,
        cadenceRpm: current.status === 'paused' ? 0 : sensorCadence ?? pose.cadenceRpm,
        reducedMotion,
        others: others(),
      };
      if (pass) {
        try {
          pass.draw(input, dtSec, current.status === 'paused');
          writeTags(pass.tags());
        } catch {
          fallback();
          sizeFallback();
        }
      }
      if (!pass && scene && ctx) scene.draw(ctx, input, dtSec);
      lastDraw = now;
    };

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = (now - lastFrame) / 1000;
      lastFrame = now;
      advance(Math.min(dt, 0.25));
      // Position and gears settle every frame, also when reduced motion draws only once a second.
      const current = rideRef.current;
      const riderKg = riderPhysics(current.course.riderKg).massKg - BIKE_MASS_KG;
      updateRiderPose(pose, { speedMps: shownSpeed(), gradient: gradientAt(state.distanceM, course), powerWatts: livePower(current) ?? 0, riderKg }, dt);
      if (!reducedMotion || now - lastDraw >= 1000) render(now, reducedMotion ? Math.min(1.5, (now - lastDraw) / 1000) : dt);
      writeStats(now);
    };
    const running = () => onScreen && !document.hidden;
    const sync = () => {
      if (running() && !frame) {
        lastFrame = performance.now();
        frame = requestAnimationFrame(loop);
      } else if (!running() && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    // While the loop is stopped (hidden tab, scrolled away), keep the stats current on each ride update.
    engineRef.current = {
      onRide: () => {
        if (frame) return;
        advance(0);
        writeStats(performance.now());
      },
    };

    const sizeFallback = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      scene?.resize(rect.width, rect.height, dpr, getComputedStyle(canvas).fontFamily || 'sans-serif');
    };
    const resize = () => {
      if (pass) {
        const rect = canvas.getBoundingClientRect();
        pass.resize(rect.width, rect.height, window.devicePixelRatio || 1, profilePanelRef.current?.offsetHeight ?? 0);
      } else sizeFallback();
      render(performance.now(), 0);
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      fallback();
      resize();
    };
    const onMotion = () => {
      reducedMotion = reducedQuery.matches;
      if (!reducedMotion && !pass) {
        try {
          pass = nordicPass(glCanvas, course);
        } catch {
          pass = null;
        }
      }
      if (reducedMotion || !pass) fallback();
      else glCanvas.style.display = 'block';
      resize();
    };
    glCanvas.addEventListener('webglcontextlost', onContextLost);
    glCanvas.addEventListener('webglcontextrestored', onMotion);
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    if (profilePanelRef.current) resizeObserver.observe(profilePanelRef.current);
    const intersection = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      sync();
    });
    intersection.observe(canvas);
    reducedQuery.addEventListener('change', onMotion);
    document.addEventListener('visibilitychange', sync);
    onMotion();
    sync();
    writeStats(performance.now());

    return () => {
      glCanvas.removeEventListener('webglcontextlost', onContextLost);
      glCanvas.removeEventListener('webglcontextrestored', onMotion);
      pass?.dispose();
      trackActivity(null);
      cancelAnimationFrame(frame);
      frame = 0;
      engineRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      reducedQuery.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [course, profile, trackActivity]);

  useEffect(() => { togetherRef.current = together; }, [together]);

  useEffect(() => {
    rideRef.current = ride;
    engineRef.current?.onRide();
  }, [ride]);

  const power = ride.threeSecondPowerWatts;
  const note = ride.status !== 'paused' && livePower(ride) === null && ride.reading.speedMetersPerSecond === null ? 'No power – connect a trainer or power meter to ride' : null;

  return (
    <div className="@container relative h-full w-full overflow-hidden bg-[#0B0F15]" role="group" aria-label={`Virtual course: ${course.name}`}>
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
      <canvas ref={glRef} aria-hidden="true" className="absolute inset-0 block h-full w-full" />
      <div ref={tagsRef} aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden text-[11px] font-medium text-white" style={textShadow}>
        {[0, 1, 2].map((i) => <span key={i} hidden className="absolute left-0 top-0 rounded bg-[rgb(11_15_21/0.55)] px-1.5 py-0.5 whitespace-nowrap" />)}
      </div>
      <p className="sr-only">
        {course.name}, a {Math.round(course.lengthM / 100) / 10} km loop. {course.description} Your power sets the rider’s speed and the ride’s distance.
      </p>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#0B0F15]/40 to-transparent @md:h-32" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0F15]/85 to-transparent @md:h-36" />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 top-[var(--course-controls,0px)] flex flex-col justify-between p-3 @md:p-5" style={textShadow}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            {ride.workout && <CourseWorkout block={ride.workout} ftp={ride.ftpWatts} />}
            {together && <NearbyRiders together={together} />}
          </div>
          <dl className="ml-auto flex shrink-0 flex-col items-end text-right rounded-lg bg-[rgb(11_15_21/0.55)] px-3 py-2">
            <dt className="sr-only">Speed</dt>
            <dd className="flex items-baseline gap-1">
              <span ref={speedRef} className="ride-numeral !leading-none text-[2rem] @md:text-[3rem]">0.0</span>
              <span className="text-[12px] text-[#d8e1ea]">km/h</span>
            </dd>
            <div className="mt-1.5 flex items-baseline gap-3 @md:mt-2.5 @md:gap-4">
              <div className="flex items-baseline gap-1">
                <dt className="sr-only">Distance</dt>
                <dd className="flex items-baseline gap-1">
                  <span ref={distanceRef} className="ride-numeral !leading-none text-lg @md:text-2xl">0.0</span>
                  <span className="text-[12px] text-[#d8e1ea]">km</span>
                </dd>
              </div>
              <div className="flex items-baseline gap-1">
                <dt className="sr-only">Gradient</dt>
                <dd className="flex items-baseline gap-1">
                  <span ref={gradientRef} className="ride-numeral !leading-none text-lg @md:text-2xl">0.0</span>
                  <span className="text-[12px] text-[#d8e1ea]">%</span>
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <div>
          <dl className="mb-1 hidden grid-cols-[auto_1fr_auto] items-end text-xs text-white [@media(max-height:760px)]:grid @md:!hidden">
            <div className="rounded-md bg-[#0B0F15]/75 px-2 py-1"><dt className="sr-only">Power</dt><dd><PowerValue watts={power} ftp={ride.status === 'paused' ? null : ride.ftpWatts} live /> W</dd></div>
            {ride.showHeart && <div className="col-start-3 row-start-1 rounded-md bg-[#0B0F15]/75 px-2 py-1 text-right"><dt className="sr-only">Heart rate</dt><dd>{ride.reading.heartRateBpm ?? '--'} bpm</dd></div>}
            {ride.showCadence && <div className="col-start-3 rounded-md bg-[#0B0F15]/75 px-2 py-1 text-right"><dt className="sr-only">Cadence</dt><dd>{ride.reading.cadenceRpm == null ? '--' : Math.round(ride.reading.cadenceRpm)} rpm</dd></div>}
          </dl>
          <div className="mb-2 flex items-end justify-between gap-4 @md:mb-5">
            <div className="min-w-0">
              <dl className="-mx-3 -mb-2 hidden rounded-lg bg-[rgb(11_15_21/0.55)] px-3 py-2 @md:block">
                <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#d8e1ea]">Power</dt>
                <dd className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="ride-numeral !leading-none text-[2.75rem]"><PowerValue watts={power} ftp={ride.status === 'paused' ? null : ride.ftpWatts} live /></span>
                  {ride.targetWatts !== null ? <span className="data text-sm text-[var(--text-secondary)]">/ <PowerValue watts={ride.targetWatts} ftp={ride.ftpWatts} /> W</span> : power !== null ? <span className="text-[12px] text-[#d8e1ea]">W</span> : null}
                </dd>
              </dl>
              {note ? <p className="mt-1 hidden @md:block text-[12px] text-[var(--text-secondary)]">{note}</p> : null}
            </div>
            <dl className="-mx-3 -mb-2 hidden items-end gap-5 rounded-lg bg-[rgb(11_15_21/0.55)] px-3 py-2 text-right @md:flex">
              {ride.showHeart && <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#d8e1ea]">Heart rate</dt>
                <dd className="mt-1.5 flex items-baseline justify-end gap-1">
                  <span className="ride-numeral !leading-none text-[2rem]">{ride.reading.heartRateBpm ?? '--'}</span>
                  {ride.reading.heartRateBpm !== null ? <span className="text-[12px] text-[#d8e1ea]">bpm</span> : null}
                </dd>
              </div>}
              {ride.showCadence && <div>
                <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#d8e1ea]">Cadence</dt>
                <dd className="mt-1.5 flex items-baseline justify-end gap-1">
                  <span className="ride-numeral !leading-none text-[1.75rem]">{ride.reading.cadenceRpm !== null ? Math.round(ride.reading.cadenceRpm) : '--'}</span>
                  {ride.reading.cadenceRpm !== null ? <span className="text-[12px] text-[#d8e1ea]">rpm</span> : null}
                </dd>
              </div>}
            </dl>
          </div>

          <div className="relative h-7 @md:h-10" aria-hidden="true">
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
              <defs>
                <clipPath id={`course-ridden-${sessionId}`}>
                  <rect ref={progressRef} x="0" y="0" width="0" height="100" />
                </clipPath>
              </defs>
              <path d={profile.area} fill="var(--text)" fillOpacity="0.07" />
              <path d={profile.area} fill="var(--text)" fillOpacity="0.2" clipPath={`url(#course-ridden-${sessionId})`} />
              <path d={profile.line} fill="none" stroke="var(--brand)" strokeOpacity="0.7" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
            </svg>
            {together?.nearby.map(({ id, lap }) => (
              <div key={id} className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#d8e1ea] opacity-80" style={{ left: `${lap * 100}%`, top: `${profile.y(course.elevationM[Math.floor(lap * course.elevationM.length)] ?? course.minElevationM)}%` }} />
            ))}
            <div ref={markerRef} className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0B0F15] bg-[var(--text)]" style={{ left: '0%', top: '92%' }} />
          </div>
          <div ref={profilePanelRef} className="-mx-3">
            {profileChart ? <div className="mt-2 rounded-lg bg-[rgb(11_15_21/0.72)] px-3 pb-1 pt-3">{profileChart}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
