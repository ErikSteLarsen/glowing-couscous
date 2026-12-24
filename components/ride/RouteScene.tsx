import { isRealRoute, type CourseId } from '@/lib/ride/virtual-course';
import type { RealRouteId } from '@/lib/ride/real-routes';

type Peak = [x: number, top: number, halfWidth: number];
type Tree = [x: number, base: number, height: number, autumn?: boolean];

// Colours come from the ride's landscape in entertainment/course (panorama.ts and terrain.ts).
const FAR = { lit: '#e4ae9b', dark: '#ac8994' };
const NEAR = { lit: '#b88182', dark: '#57617e' };
const PINE = { lit: '#275455', dark: '#122f39' };
const AUTUMN = { lit: '#f49a37', dark: '#a44624' };

type Scene = {
  sky: string[];
  sun: [x: number, y: number];
  horizon: number;
  far: Peak[];
  near: Peak[];
  water: string[];
  trees: Tree[];
  hills?: { lit: string; dark: string };
  /** Drawn in front of the hills, like a skyline. */
  landmarks?: (props: object) => React.JSX.Element;
};
const scenes: Record<Exclude<CourseId, RealRouteId>, Scene> = {
  lakeside: {
    sky: ['#275176', '#6899ad', '#f6b59e'],
    sun: [330, 22],
    horizon: 46,
    far: [[250, 16, 66], [395, 7, 84], [520, 14, 70], [650, 6, 88]],
    near: [[300, 30, 62], [455, 23, 74], [590, 25, 70]],
    water: ['#6b96a7', '#30687a'],
    trees: [[262, 78, 30], [276, 80, 38], [548, 80, 44], [563, 80, 34, true], [578, 80, 50], [640, 80, 40], [656, 80, 54], [671, 80, 38, true]],
  },
  riverside: {
    sky: ['#2b7cc0', '#69b1df', '#e6f1e4'],
    sun: [500, 24],
    horizon: 48,
    far: [[300, 36, 110], [470, 33, 130], [640, 35, 110]],
    near: [],
    hills: { lit: '#8fbf8c', dark: '#5f9a78' },
    water: ['#b9dfe2', '#4f97b5'],
    trees: [[270, 80, 34], [284, 80, 44], [299, 80, 30], [404, 80, 28], [560, 80, 36], [575, 80, 46], [591, 80, 34], [648, 80, 42], [664, 80, 32]],
  },
  world: {
    sky: ['#263c63', '#a499aa', '#f8bf92'],
    sun: [395, 24],
    horizon: 52,
    far: [[300, 30, 90], [470, 26, 110], [640, 30, 90]],
    near: [],
    hills: { lit: '#8b7f98', dark: '#6b6787' },
    water: ['#72a9ae', '#226979'],
    trees: [],
    landmarks: WorldLandmarks,
  },
};
/** A town on real streets: a wooded ridge, a church and houses by the water. */
const town: Scene = {
  sky: ['#2f7fc0', '#8cc3e2', '#f8ead0'],
  sun: [285, 20],
  horizon: 56,
  far: [],
  near: [],
  water: ['#8fb9bf', '#3f8298'],
  trees: [],
  landmarks: TownLandmarks,
};

const drammen: Scene = { ...town, landmarks: DrammenLandmarks };

function sceneOf(courseId: CourseId): Scene {
  if (courseId === 'drammen') return drammen;
  return isRealRoute(courseId) ? town : scenes[courseId];
}

function Mountain({ peak: [x, top, half], horizon, tint, snow = false }: {
  peak: Peak;
  horizon: number;
  tint: { lit: string; dark: string };
  snow?: boolean;
}) {
  const cap = (horizon - top) * 0.34;
  const capHalf = half * 0.34;
  return (
    <>
      <path d={`M${x - half} ${horizon}L${x} ${top}L${x + half * 0.14} ${horizon}Z`} fill={tint.lit} />
      <path d={`M${x} ${top}L${x + half} ${horizon}H${x + half * 0.14}Z`} fill={tint.dark} />
      {snow && (
        <>
          <path d={`M${x} ${top}L${x - capHalf} ${top + cap}L${x - capHalf * 0.3} ${top + cap * 0.7}L${x + half * 0.05} ${top + cap}Z`} fill="#ffe7ce" />
          <path d={`M${x} ${top}L${x + capHalf} ${top + cap}L${x + half * 0.05} ${top + cap}Z`} fill="#d6cad4" />
        </>
      )}
    </>
  );
}

/** Pyramids, a red suspension bridge and a pagoda. */
function WorldLandmarks() {
  return (
    <g>
      <path d="M262 56L296 22L304 56Z" fill="#eacba2" />
      <path d="M296 22L330 56H304Z" fill="#b88562" />
      <path d="M322 56L342 36L347 56Z" fill="#eacba2" />
      <path d="M342 36L362 56H347Z" fill="#b88562" />
      <path d="M405 53H565M420 53Q436 48 448 19Q487 68 526 19Q538 48 554 53" fill="none" stroke="#b95032" strokeWidth="2.5" />
      <path d="M448 14V62M526 14V62" stroke="#b95032" strokeWidth="5" />
      {[0, 1, 2, 3, 4].map((storey) => (
        <g key={storey}>
          <rect x={612 + storey} y={49 - storey * 8} width={22 - storey * 2} height="8" fill="#4c3b41" />
          <path d={`M${603 + storey * 1.5} ${51 - storey * 8}L${611 + storey} ${46 - storey * 8}H${635 - storey}L${643 - storey * 1.5} ${51 - storey * 8}Z`} fill="#27414d" />
        </g>
      ))}
      <path d="M623 14V3" stroke="#27414d" strokeWidth="1.5" />
    </g>
  );
}

const WALLS = ['#f2ede2', '#e6bd6e', '#a8463a', '#f2ede2', '#b9bfbf', '#dcaa58', '#f4f0e8'];

/** The wooded ridge, the church and a row of houses by the water. */
function TownLandmarks({ houses = 16 }: { houses?: number }) {
  return (
    <g>
      <path d="M150 56Q230 12 330 22T460 18T590 26T680 20V56Z" fill="#6f9a78" />
      <path d="M120 56Q240 28 370 37T540 34T680 40V56Z" fill="#547f5c" />
      <path d="M352 56V40H384V56ZM361 40V26H375V40Z" fill="#a9553f" />
      <path d="M359 26L368 6L377 26Z" fill="#4c5a55" />
      {Array.from({ length: houses }, (_, index) => (
        <g key={index}>
          <rect x={396 + index * 17} y={46 + (index % 2) * 2} width="14" height="10" fill={WALLS[index % WALLS.length]} />
          <path d={`M${394 + index * 17} ${46 + (index % 2) * 2}l9 -6l9 6Z`} fill={index % 3 ? '#8f4637' : '#4d4a50'} />
        </g>
      ))}
    </g>
  );
}

/** The town with its white cable bridge. */
function DrammenLandmarks() {
  return (
    <g>
      <TownLandmarks houses={7} />
      <path d="M530 60H670" stroke="#f7f7f4" strokeWidth="2.5" />
      {[582, 618].map((foot, index) => (
        <g key={foot} stroke="#fbfbf8">
          <path d={`M${foot} 66L${foot + (index ? 7 : -7)} 8`} strokeWidth="3" />
          {[-44, -30, -16, 16, 30, 44].map((reach) => <path key={reach} d={`M${foot + (index ? 7 : -7)} 9L${foot + reach} 60`} strokeWidth="0.7" />)}
        </g>
      ))}
    </g>
  );
}

function ConeTree({ tree: [x, base, height, autumn] }: { tree: Tree }) {
  const { lit, dark } = autumn ? AUTUMN : PINE;
  return [0, 0.28, 0.54].map((lift) => {
    const y = base - height * lift;
    const top = y - height * 0.46;
    const half = height * 0.24 * (1 - lift * 0.7);
    return (
      <g key={lift}>
        <path d={`M${x} ${top}L${x - half} ${y}H${x}Z`} fill={lit} />
        <path d={`M${x} ${top}L${x + half} ${y}H${x}Z`} fill={dark} />
      </g>
    );
  });
}

/** A small painting of a route in the colours of its ride view. */
export function RouteScene({ courseId, className }: { courseId: CourseId; className: string }) {
  const { sky, sun, horizon, far, near, water, trees, hills = FAR, landmarks: Landmarks } = sceneOf(courseId);
  const skyId = `route-sky-${courseId}`;
  const waterId = `route-water-${courseId}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 680 80" preserveAspectRatio="xMaxYMid slice" className={className}>
      <defs>
        <linearGradient id={skyId} x2="0" y2="1">
          {sky.map((color, index) => <stop key={color} offset={index / (sky.length - 1)} stopColor={color} />)}
        </linearGradient>
        <linearGradient id={waterId} x2="0" y2="1">
          {water.map((color, index) => <stop key={color} offset={index / (water.length - 1)} stopColor={color} />)}
        </linearGradient>
      </defs>
      <rect width="680" height={horizon} fill={`url(#${skyId})`} />
      <circle cx={sun[0]} cy={sun[1]} r="22" fill="#ffefa7" opacity="0.3" />
      <circle cx={sun[0]} cy={sun[1]} r="8" fill="#fffbdc" />
      {far.map((peak) => <Mountain key={peak[0]} peak={peak} horizon={horizon} tint={hills} snow={courseId === 'lakeside'} />)}
      {near.map((peak) => <Mountain key={peak[0]} peak={peak} horizon={horizon} tint={NEAR} />)}
      <rect y={horizon} width="680" height={80 - horizon} fill={`url(#${waterId})`} />
      {Array.from({ length: 44 }, (_, index) => (
        <rect key={index} x={(index * 97) % 680} y={horizon + 2 + ((index * 7) % (76 - horizon))} width={4 + (index % 4) * 4} height="1.5"
          fill={index % 3 ? '#adc9ce' : '#ffdb9f'} opacity="0.5" />
      ))}
      {trees.map((tree) => <ConeTree key={tree[0]} tree={tree} />)}
      {Landmarks && <Landmarks />}
    </svg>
  );
}
