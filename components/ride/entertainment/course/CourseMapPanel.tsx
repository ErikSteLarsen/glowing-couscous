import { useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { courseOutline, elevationAt, isRealRoute, lapDistance, type CourseId, type VirtualCourse } from '@/lib/ride/virtual-course';
import { floatingPanel, ridePanelPadding } from '@/components/ride/panel';
import { REAL_ROUTES } from '@/lib/ride/real-routes';

/** Another rider as a dot: place on the road, and whether they ride in the rider's group. */
export type MapRider = { atM: number; slot: number };
export type CourseMapHandle = { move: (roadM: number, riddenM: number, others: readonly MapRider[]) => void };

const OUTLINE_STEP_M = 20;
/** Width of the map against its height, and how much of the course it shows at once. */
const ASPECT = 2.4, ZOOM = 0.42;
/** The elevation shows a third of the lap, most of it still ahead. */
const STRETCH = 1 / 3, BEHIND = 0.25;
/** As many as the room ever sends: the nearest and the group. */
const DOTS = Array.from({ length: 40 }, (_, i) => i);
const dot = 'absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-[#0B0F15] @md:size-2';
const STRANGER = '#aab4bf', FRIEND = '#ffb648';
const marker = 'absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0B0F15] bg-[#5cc0ec] @md:size-4';

/** The part of the course around the rider from above, with north up, and the elevation around them. Moves only when told to, so it costs next to nothing. */
export function CourseMapPanel({ ref, course, className = '' }: { ref: Ref<CourseMapHandle>; course: VirtualCourse & { id: CourseId }; className?: string }) {
  const mapRef = useRef<SVGSVGElement>(null);
  const startRef = useRef<HTMLDivElement>(null);
  const heightsRef = useRef<SVGSVGElement>(null);
  const riddenRef = useRef<SVGPathElement>(null);
  const riderRef = useRef<HTMLDivElement>(null);
  const climbedRef = useRef<SVGSVGElement>(null);
  const heightRef = useRef<HTMLDivElement>(null);
  const lapRef = useRef<HTMLSpanElement>(null);
  const dotsRef = useRef<HTMLDivElement>(null);
  const heightDotsRef = useRef<HTMLDivElement>(null);

  const map = useMemo(() => {
    const points = courseOutline(course, OUTLINE_STEP_M);
    const xs = points.filter((_, i) => i % 2 === 0), ys = points.filter((_, i) => i % 2 === 1);
    const corners = xs.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(0)} ${ys[i].toFixed(0)}`);
    const at = (metre: number) => {
      const step = metre / OUTLINE_STEP_M, i = Math.min(Math.floor(step), xs.length - 2), t = step - i;
      return { x: xs[i] + (xs[i + 1] - xs[i]) * t, y: ys[i] + (ys[i + 1] - ys[i]) * t };
    };
    const [west, east, north, south] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const width = Math.max(east - west, (south - north) * ASPECT) * ZOOM, height = width / ASPECT, pad = width * 0.08;
    /** Follow the rider, but stop at the edge of the course instead of showing empty land. */
    const from = (middle: number, size: number, low: number, high: number) =>
      size >= high - low ? (low + high - size) / 2 : Math.min(high - size, Math.max(low, middle - size / 2));
    const windowAt = ({ x, y }: { x: number; y: number }) => ({ x: from(x, width, west - pad, east + pad), y: from(y, height, north - pad, south + pad) });
    return { corners, at, windowAt, width, height };
  }, [course]);

  const profile = useMemo(() => {
    const stretch = course.lengthM * STRETCH, step = course.lengthM / 480;
    const heights: Array<{ d: number; e: number }> = [];
    // A little of the laps before and after, so the start line passes by like any other place.
    for (let d = -stretch; d <= course.lengthM + stretch; d += step) heights.push({ d, e: elevationAt(d, course) });
    /** The heights to show between two places. Gentle land stays gentle: never stretch less than 25 m of relief. */
    const range = (from: number, to: number) => {
      let low = Infinity, high = -Infinity;
      for (const { d, e } of heights) if (d >= from - step && d <= to + step) {
        low = Math.min(low, e);
        high = Math.max(high, e);
      }
      const span = Math.max(25, high - low) * 1.25;
      return { top: low + span * 0.92, span };
    };
    const line = heights.map(({ d, e }) => `${d.toFixed(0)} ${(-e).toFixed(2)}`).join('L');
    return { area: `M${-stretch} 9999L${line}V9999Z`, range, stretch };
  }, [course]);

  useImperativeHandle(ref, () => ({
    move(distanceM, riddenM, others) {
      const metre = lapDistance(distanceM, course);
      const rider = map.at(metre), view = map.windowAt(rider), start = map.at(0);
      mapRef.current?.setAttribute('viewBox', `${view.x.toFixed(1)} ${view.y.toFixed(1)} ${map.width} ${map.height}`);
      const place = (element: HTMLElement | null, { x, y }: { x: number; y: number }) => {
        if (element) Object.assign(element.style, { left: `${((x - view.x) / map.width) * 100}%`, top: `${((y - view.y) / map.height) * 100}%` });
      };
      place(riderRef.current, rider);
      place(startRef.current, start);
      riddenRef.current?.setAttribute('d', `${map.corners.slice(0, Math.floor(metre / OUTLINE_STEP_M) + 1).join('')}L${rider.x.toFixed(0)} ${rider.y.toFixed(0)}`);
      const { stretch } = profile, left = metre - stretch * BEHIND, { top, span } = profile.range(left, left + stretch);
      for (const heights of [heightsRef.current, climbedRef.current]) heights?.setAttribute('viewBox', `${left.toFixed(1)} ${(-top).toFixed(2)} ${stretch.toFixed(1)} ${span.toFixed(2)}`);
      // Only what was ridden is bright: before the first start line there is nothing.
      if (climbedRef.current) climbedRef.current.style.clipPath = `inset(0 ${100 - BEHIND * 100}% 0 ${Math.max(0, BEHIND - riddenM / stretch) * 100}%)`;
      if (heightRef.current) heightRef.current.style.top = `${((top - elevationAt(metre, course)) / span) * 100}%`;
      if (lapRef.current) lapRef.current.textContent = (metre / 1000).toFixed(1);
      for (let i = 0; i < DOTS.length; i++) {
        const onMap = dotsRef.current?.children[i] as HTMLElement | undefined;
        const onHeights = heightDotsRef.current?.children[i] as HTMLElement | undefined;
        const other = others[i];
        if (!onMap || !onHeights) continue;
        if (!other) {
          onMap.hidden = onHeights.hidden = true;
          continue;
        }
        const theirs = lapDistance(other.atM, course);
        const tint = other.slot >= 0 ? FRIEND : STRANGER;
        const spot = map.at(theirs);
        onMap.hidden = spot.x < view.x || spot.x > view.x + map.width || spot.y < view.y || spot.y > view.y + map.height;
        onMap.style.backgroundColor = onHeights.style.backgroundColor = tint;
        onMap.style.zIndex = onHeights.style.zIndex = other.slot >= 0 ? '1' : '0';
        place(onMap, spot);
        // The way round the lap that is shorter, from the rider's own place in the elevation.
        let ahead = theirs - metre;
        if (ahead > course.lengthM / 2) ahead -= course.lengthM;
        else if (ahead < -course.lengthM / 2) ahead += course.lengthM;
        const along = BEHIND + ahead / stretch;
        onHeights.hidden = along < 0 || along > 1;
        onHeights.style.left = `${along * 100}%`;
        onHeights.style.top = `${((top - elevationAt(theirs, course)) / span) * 100}%`;
      }
    },
  }), [course, map, profile]);

  const line = { fill: 'none', strokeLinejoin: 'round', vectorEffect: 'non-scaling-stroke', className: 'stroke-[2.5px] @md:stroke-[4px]' } as const;
  return (
    <div aria-hidden="true" data-course-map className={`${floatingPanel} ${ridePanelPadding} flex w-28 flex-col @md:w-56 [@media(min-height:800px)]:@4xl:w-64 ${className}`}>
      <div className="mb-1.5 hidden items-baseline justify-between gap-3 text-sm @md:flex">
        <span className="truncate font-medium text-white">{course.name}</span>
        <span className="shrink-0 tabular-nums text-[#d8e1ea]"><span ref={lapRef}>0.0</span> of {(course.lengthM / 1000).toFixed(0)} km</span>
      </div>
      <div className="relative overflow-hidden rounded" style={{ aspectRatio: ASPECT }}>
        <svg ref={mapRef} className="absolute inset-0 h-full w-full">
          {isRealRoute(course.id) && <path d={REAL_ROUTES[course.id].water} fill="#2b5268" fillRule="evenodd" />}
          <path d={map.corners.join('')} {...line} stroke="#7f8d9b" />
          <path ref={riddenRef} {...line} stroke="#fff" />
        </svg>
        <div ref={startRef} className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] bg-white ring-2 ring-[#0B0F15]" />
        <div ref={dotsRef}>{DOTS.map((i) => <div key={i} hidden className={dot} />)}</div>
        <div ref={riderRef} className={`${marker} z-[2]`} />
      </div>
      <div className="relative mt-1.5 h-5 @md:mt-2.5 @md:h-9">
        <svg ref={heightsRef} preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><path d={profile.area} fill="#56636f" /></svg>
        <svg ref={climbedRef} preserveAspectRatio="none" className="absolute inset-0 h-full w-full"><path d={profile.area} fill="#dfe6ec" /></svg>
        <div ref={heightDotsRef}>{DOTS.map((i) => <div key={i} hidden className={dot} />)}</div>
        <div ref={heightRef} className={`${marker} z-[2] @md:!size-3`} style={{ left: `${BEHIND * 100}%` }} />
      </div>
    </div>
  );
}
