'use client';

import { RiderLookContext } from '@/components/customize/RiderLookContext';
import { CourseWorkout } from './course/CourseWorkout';
import { PowerTarget, Reading } from '@/components/ride/PowerTarget';
import { floatingPanel, ridePanelPadding } from '@/components/ride/panel';
import { useContext, useEffect, useRef, type ReactNode } from 'react';

import { framePacer, readFrameRate } from '@/lib/ride/frame-rate';
import { followRecorder } from '@/lib/ride/course-follow';
import { createRiderPose, updateRiderPose } from '@/lib/ride/rider-pose';
import { BIKE_MASS_KG, courseForRide, createRiderState, gradientAt, riderPhysics } from '@/lib/ride/virtual-course';
import { lapGap } from '@/lib/ride-together/room';
import { NearbyRiders } from '../together/NearbyRiders';
import { LOST_MS, type RideTogether } from '../together/use-ride-together';
import { nordicPass } from './course/nordic';
import { CourseMapPanel, type CourseMapHandle } from './course/CourseMapPanel';
import { CourseScene } from './course/scene';
import type { EntertainmentRide } from './types';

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

const readingBox = `col-span-2 grid grid-cols-subgrid ${floatingPanel} ${ridePanelPadding}`;
/** Heart rate and cadence share the columns of power and target above them. */
const bodyBox = `${readingBox} grid-flow-col grid-rows-[auto_auto] items-baseline`;
const bodyReading = { labelSize: 'text-[11px] leading-3 @md:text-sm @md:leading-5', size: 'text-xl @md:text-[2.25rem]', unitSize: 'text-[12px] leading-none @md:text-base @md:leading-6' };
const textShadow = { textShadow: '0 1px 6px rgb(0 0 0 / 70%)' };
/** Darkens the top of the scene, under the header when it runs behind it, and fades out without an edge. */
const topShade = { background: 'linear-gradient(to bottom, rgb(11 15 21 / 0.5), rgb(11 15 21 / 0.38) 30%, rgb(11 15 21 / 0.2) 60%, rgb(11 15 21 / 0.07) 85%, transparent)' };
/**
 * The panels keep the header's distance to the screen's edges and 8 px to each other, the ride bar included.
 * `--course-controls` is how far the header and ride bar reach into the scene; `--course-top` is where the panels start.
 */
const overlay = 'pointer-events-none absolute inset-0 flex flex-col justify-between px-3 pb-3 pt-[var(--course-top)] '
  + '[--course-top:max(12px,calc(var(--course-controls,0px)_+_8px))] @md:px-5 @md:pb-5 @md:[--course-top:max(20px,calc(var(--course-controls,0px)_+_8px))]';

/** Virtual course: an animated rider on the ride's route, where the recorder's power-based distance puts them. */
export function CourseView({ ride, profileChart, together }: { ride: EntertainmentRide; profileChart?: ReactNode; together: RideTogether | null }) {
  const look = useContext(RiderLookContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const rideRef = useRef(ride);
  const togetherRef = useRef(together);
  const tagsRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<{ onRide: () => void } | null>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const distanceRef = useRef<HTMLSpanElement>(null);
  const gradientRef = useRef<HTMLSpanElement>(null);
  const mapRef = useRef<CourseMapHandle>(null);
  const profilePanelRef = useRef<HTMLDivElement>(null);
  const course = courseForRide(ride.course);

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
      scene ??= new CourseScene(course, look);
    };
    // The view rides the same bike model every frame from live power, so speed changes smoothly instead of
    // once a second, and is pulled gently toward the recorder's position, which decides the ride's distance.
    // While riding, the shown position only moves forward, so a slowing rider never slides back.
    const state = createRiderState(positionNow(rideRef.current, Date.now()), rideRef.current.course.speedMps);
    const pose = createRiderPose();
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = reducedQuery.matches;
    let frame = 0;
    let onScreen = true;
    let lastFrame = performance.now();
    const due = framePacer();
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
      mapRef.current?.move(state.distanceM);
      const gradient = gradientAt(state.distanceM, course);
      const percent = Math.round(gradient * 1000) / 10;
      if (speedRef.current) speedRef.current.textContent = (shownSpeed() * 3.6).toFixed(1);
      if (distanceRef.current) distanceRef.current.textContent = (state.distanceM / 1000).toFixed(1);
      if (gradientRef.current) {
        gradientRef.current.textContent = `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(1)}`;
      }
    };

    const others = () => {
      const link = togetherRef.current?.link;
      if (!link) return [];
      const now = link.serverNow();
      return [...link.riders.values()].filter(({ track }) => track.ageMs(now) < LOST_MS).map(({ id, watts, track }) => ({
        id, watts, paused: track.paused, speedMps: track.speedAt(now), gapM: lapGap(state.distanceM, track.distanceAt(now), course.lengthM),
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
        targetWatts: current.target && 'watts' in current.target ? current.target.watts : null,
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
      if (!due(now, readFrameRate())) return;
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
          pass = nordicPass(glCanvas, course, look);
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
      cancelAnimationFrame(frame);
      frame = 0;
      engineRef.current = null;
      resizeObserver.disconnect();
      intersection.disconnect();
      reducedQuery.removeEventListener('change', onMotion);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [course, look]);

  useEffect(() => { togetherRef.current = together; }, [together]);

  useEffect(() => {
    rideRef.current = ride;
    engineRef.current?.onRide();
  }, [ride]);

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
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--course-header,0px)_+_6rem)] @md:h-[calc(var(--course-header,0px)_+_8rem)]" style={topShade} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0F15]/85 to-transparent @md:h-36" />

      <div className={overlay}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            {ride.workout && <CourseWorkout block={ride.workout} ftp={ride.ftpWatts} />}
            {together && <NearbyRiders together={together} />}
          </div>
          <dl className={`${floatingPanel} ${ridePanelPadding} ml-auto flex shrink-0 flex-col items-end text-right`}>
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

        {/* On desktop held to the bottom: a notice under the ride bar moves the readings above, never these. */}
        <div className="@4xl:absolute @4xl:inset-x-5 @4xl:bottom-5">
          {note ? <p className="mb-2 hidden text-[12px] text-[var(--text-secondary)] @md:block" style={textShadow}>{note}</p> : null}
          <div className="flex items-end justify-between gap-2">
            {/* Tall phones show these readings above the scene instead. */}
            <div className="hidden grid-cols-[auto_auto] gap-x-3 gap-y-2 tabular-nums [--ride-label:#d8e1ea] @md:min-w-[322px] @md:gap-x-3 [@media(max-height:760px)]:grid @md:!grid">
              <div className={readingBox}>
                <PowerTarget form="course" watts={ride.threeSecondPowerWatts} target={ride.target} ftpWatts={ride.ftpWatts} paused={ride.status === 'paused'} />
              </div>
              {(ride.showHeart || ride.showCadence) && <dl className={bodyBox}>
                {ride.showHeart && <Reading {...bodyReading} label="Heart rate" value={ride.reading.heartRateBpm} unit="bpm" />}
                {ride.showCadence && <Reading {...bodyReading} label="Cadence" value={ride.reading.cadenceRpm} unit="rpm" />}
              </dl>}
            </div>
            <CourseMapPanel ref={mapRef} course={course} className="ml-auto" />
          </div>
          <div ref={profilePanelRef}>
            {profileChart ? <div className={`mt-2 ${floatingPanel} ${ridePanelPadding}`}>{profileChart}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
