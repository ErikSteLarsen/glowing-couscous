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
import type { OtherRider } from '@/lib/ride-together/client';
import { lapGap } from '@/lib/ride-together/room';
import { NearbyRiders } from '../together/NearbyRiders';
import { RideChat } from '../together/RideChat';
import { LOST_MS, type RideTogether } from '../together/use-ride-together';
import { nordicPass } from './course/nordic';
import { CourseMapPanel, type CourseMapHandle } from './course/CourseMapPanel';
import { MOST_NAMED, type OtherCyclist, type Tag } from './course/peloton';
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

/** A move along the road larger than this is a jump, unless the group's pace explains it. */
const HOP_M = 5;
/** A jump happens in the dark: out, move, back. */
const HOP_FADE_MS = 400;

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
/**
 * The chat is above the map. Phones have no room there, so it is beside the map, over any readings.
 * Wide but short screens have it between the readings and the map.
 */
const bottomPanels = "grid grid-cols-[minmax(0,1fr)_auto] grid-rows-[1fr_auto] items-end gap-x-2 [grid-template-areas:'chat_map'_'readings_map'] "
  + "[@media(min-height:700px)]:@md:[grid-template-areas:'readings_chat'_'readings_map'] "
  + "[@media(max-height:699px)]:@min-[52rem]:grid-cols-[auto_minmax(0,1fr)_auto] [@media(max-height:699px)]:@min-[52rem]:[grid-template-areas:'readings_chat_map']";
const chatPlace = 'min-w-0 [grid-area:chat] [@media(min-height:700px)]:@md:mb-2';
const readingsPlace = 'mt-2 hidden justify-self-start [grid-area:readings] @md:block [@media(max-height:760px)]:block [@media(min-height:700px)]:@md:mt-0 [@media(max-height:699px)]:@min-[52rem]:mt-0';

/** Virtual course: an animated rider on the ride's route, where the recorder's power-based distance puts them. */
export function CourseView({ ride, profileChart, together }: { ride: EntertainmentRide; profileChart?: ReactNode; together: RideTogether | null }) {
  const look = useContext(RiderLookContext);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<HTMLCanvasElement>(null);
  const rideRef = useRef(ride);
  const togetherRef = useRef(together);
  const tagsRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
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
      // The flat picture has nobody else in it.
      writeTags([]);
      ctx ??= canvas.getContext('2d', { alpha: false });
      scene ??= new CourseScene(course, look);
    };
    // The view rides the same bike model every frame from live power, so speed changes smoothly instead of
    // once a second, and is pulled gently toward the recorder's position, which decides the ride's distance.
    // While riding, the shown position only moves forward, so a slowing rider never slides back.
    const state = createRiderState(positionNow(rideRef.current, Date.now()), rideRef.current.course.speedMps);
    // How far the rider has been moved along the road (to stay with a group), as far as the picture knows it.
    // Small moves are spread over a second; a jump waits for the dark and is then taken at once.
    let moved = rideRef.current.course.roadShiftM ?? 0;
    let toGo = 0, pace = 0;
    let hopAt: number | null = null;
    let hopped = false;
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
    /** The metres the picture has not caught up with yet. */
    const follow = (dtSec: number, now: number) => {
      const ride = rideRef.current;
      const shift = ride.course.roadShiftM ?? 0;
      const delta = shift - moved;
      // Whole laps are the same place.
      const jump = delta ? lapGap(0, delta, course.lengthM) : 0;
      const hop = Math.abs(jump) > Math.max(HOP_M, glideLimit());
      // The fade is over once the move is made; frames far apart must not restart it forever.
      if (!hop && hopAt !== null && now - hopAt >= HOP_FADE_MS) hopAt = null;
      if (hop) {
        // A stopped picture or reduced motion needs no fade.
        const instant = reducedMotion || !dtSec;
        if (!instant) hopAt ??= now;
        if (instant || now - hopAt! >= HOP_FADE_MS / 2) {
          state.distanceM += delta;
          moved = shift;
          toGo = 0;
          hopped = true;
          pass?.hop(jump);
        }
      } else if (delta) {
        state.distanceM += delta - jump;
        moved = shift;
        toGo += jump;
        pace = Math.abs(toGo);
      }
      if (toGo) {
        // Never far enough back in one frame to be seen rolling backwards.
        const most = dtSec ? Math.max(pace, 1) * dtSec : Math.abs(toGo);
        const step = Math.max(-Math.max(state.speedMps * dtSec * 0.7, dtSec ? 0 : -toGo), Math.min(most, toGo));
        state.distanceM += step;
        toGo -= step;
      }
      return shift - moved + toGo;
    };
    /** How far one second of keeping up with the group can move the rider. */
    const glideLimit = () => {
      const current = togetherRef.current;
      const leader = current?.group.length ? current.link.riders.get(current.group[0]) : undefined;
      return leader ? Math.abs(leader.track.speedAt(current!.link.serverNow()) - rideRef.current.course.speedMps) + 4.5 : 0;
    };
    const advance = (dtSec: number) => {
      const ride = rideRef.current;
      const behind = follow(dtSec, performance.now());
      followRecorder(state, {
        distanceM: positionNow(ride, Date.now()) - behind,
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
      const riddenM = state.distanceM - (moved - toGo);
      mapRef.current?.move(state.distanceM, riddenM, others());
      const gradient = gradientAt(state.distanceM, course);
      const percent = Math.round(gradient * 1000) / 10;
      if (speedRef.current) speedRef.current.textContent = (shownSpeed() * 3.6).toFixed(1);
      if (distanceRef.current) distanceRef.current.textContent = (Math.max(0, riddenM) / 1000).toFixed(1);
      if (gradientRef.current) {
        gradientRef.current.textContent = `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(1)}`;
      }
    };

    // Rewritten every frame instead of made anew.
    const list: OtherCyclist[] = [];
    const pool = new Map<number, OtherCyclist>();
    const shared = { slot: -1, ownId: 0, serverMs: 0 };
    let serverNow = 0;
    const collect = (rider: OtherRider) => {
      const { id, name, look, watts, track } = rider;
      if (track.ageMs(serverNow) >= LOST_MS) return;
      let other = pool.get(id);
      if (!other) pool.set(id, other = { id, name, look, atM: 0, gapM: 0, speedMps: 0, paused: false, watts, slot: -1, says: null });
      const group = togetherRef.current!.group;
      other.name = name;
      other.look = look;
      other.watts = watts;
      other.paused = track.paused;
      other.speedMps = track.speedAt(serverNow);
      other.gapM = lapGap(state.distanceM, track.distanceAt(serverNow), course.lengthM);
      other.atM = state.distanceM + other.gapM;
      other.slot = group.length > 1 && shared.slot >= 0 ? group.indexOf(id) : -1;
      other.says = togetherRef.current!.link.chat.saying(id);
      list.push(other);
    };
    /** Everyone to show, each in their place on the road; `shared` says where the rider is in their group. */
    const others = () => {
      list.length = 0;
      const current = togetherRef.current;
      if (!current) {
        pool.clear();
        return list;
      }
      const { link, group, ownId } = current;
      serverNow = link.serverNow();
      shared.serverMs = serverNow;
      shared.ownId = ownId ?? 0;
      shared.slot = ownId !== null && group.length > 1 ? group.indexOf(ownId) : -1;
      link.riders.forEach(collect);
      if (pool.size > link.riders.size + 20) pool.clear();
      return list;
    };
    /** Names, and what is being said, over the nearest riders in the picture. */
    const writeTags = (tags: readonly Tag[]) => {
      const spans = tagsRef.current?.children ?? [];
      for (let i = 0; i < spans.length; i++) {
        const span = spans[i] as HTMLElement, tag = tags[i];
        if (span.hidden === !!tag) span.hidden = !tag;
        if (!tag) continue;
        const [bubble, name] = span.children as HTMLCollectionOf<HTMLElement>;
        if (name.textContent !== tag.name) name.textContent = tag.name;
        if (bubble.hidden === !!tag.says) bubble.hidden = !tag.says;
        if (tag.says && bubble.textContent !== tag.says) bubble.textContent = tag.says;
        span.style.transform = `translate(${tag.x.toFixed(1)}px, ${tag.y.toFixed(1)}px) translate(-50%, -100%)`;
      }
    };
    /** Dark for a moment while the rider is moved somewhere else. */
    let dimmed = 0;
    const dim = (now: number) => {
      const since = hopAt === null ? HOP_FADE_MS : now - hopAt;
      const opacity = Math.max(0, 1 - Math.abs(since - HOP_FADE_MS / 2) / (HOP_FADE_MS * 0.4));
      const shade = Math.min(1, opacity * 1.4);
      if (shade === dimmed || !fadeRef.current) return;
      dimmed = shade;
      fadeRef.current.style.opacity = shade.toFixed(3);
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
        together: togetherRef.current ? shared : undefined,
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
      // A jump is drawn at once, also between the slow frames of reduced motion.
      if (!reducedMotion || hopped || now - lastDraw >= 1000) render(now, reducedMotion ? Math.min(1.5, (now - lastDraw) / 1000) : dt);
      hopped = false;
      dim(now);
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
        {Array.from({ length: MOST_NAMED }, (_, i) => (
          <span key={i} hidden className="absolute left-0 top-0 flex flex-col items-center gap-0.5">
            <span hidden className="line-clamp-2 w-max max-w-[200px] break-words rounded-lg bg-[rgb(11_15_21/0.55)] px-1.5 py-0.5 text-center leading-[14px]" />
            <span className="whitespace-nowrap rounded bg-[rgb(11_15_21/0.55)] px-1.5 py-0.5" />
          </span>
        ))}
      </div>
      <div ref={fadeRef} aria-hidden="true" data-course-fade className="pointer-events-none absolute inset-0 bg-[#0B0F15] opacity-0" />
      <p className="sr-only">
        {course.name}, a {Math.round(course.lengthM / 100) / 10} km loop. {course.description} Your power sets the rider’s speed and the ride’s distance.
      </p>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--course-header,0px)_+_6rem)] @md:h-[calc(var(--course-header,0px)_+_8rem)]" style={topShade} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0B0F15]/85 to-transparent @md:h-36" />

      <div className={overlay} data-course-overlay>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            {ride.workout && <CourseWorkout block={ride.workout} ftp={ride.ftpWatts} />}
            {together && <NearbyRiders together={together} />}
          </div>
          <dl data-course-top-panel className={`${floatingPanel} ${ridePanelPadding} ml-auto flex shrink-0 flex-col items-end text-right`}>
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
          <div className={bottomPanels}>
            {together && <div className={chatPlace}><RideChat link={together.link} company={together.riding > 1} live={together.state !== 'stopped' && together.state !== 'replaced'} /></div>}
            <div className={readingsPlace}>
              {note ? <p className="mb-2 hidden text-[12px] text-[var(--text-secondary)] @md:block" style={textShadow}>{note}</p> : null}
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
            </div>
            <CourseMapPanel ref={mapRef} course={course} className="[grid-area:map]" />
          </div>
          <div ref={profilePanelRef}>
            {profileChart ? <div className={`mt-2 ${floatingPanel} ${ridePanelPadding}`}>{profileChart}</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}
