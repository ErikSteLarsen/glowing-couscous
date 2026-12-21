import type { CourseId } from '@/lib/ride/virtual-course';

type Peak = [x: number, top: number, halfWidth: number];
type Tree = [x: number, base: number, height: number, autumn?: boolean];

// Colours come from the ride's landscape in entertainment/course (panorama.ts and terrain.ts).
const FAR = { lit: '#e4ae9b', dark: '#ac8994' };
const NEAR = { lit: '#b88182', dark: '#57617e' };
const PINE = { lit: '#275455', dark: '#122f39' };
const AUTUMN = { lit: '#f49a37', dark: '#a44624' };

const scenes: Record<CourseId, {
  sky: string[];
  sun: [x: number, y: number];
  horizon: number;
  far: Peak[];
  near: Peak[];
  water: string[];
  trees: Tree[];
  hills?: { lit: string; dark: string };
  /** The snail courier with its letter. */
  snail?: [x: number, y: number];
}> = {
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
  delivery: {
    sky: ['#171037', '#794882', '#ff9a6a'],
    sun: [390, 20],
    horizon: 50,
    far: [[300, 14, 60], [455, 8, 76], [570, 18, 60], [665, 10, 70]],
    near: [],
    hills: { lit: '#b04b9e', dark: '#4a2f78' },
    water: ['#995790', '#242457'],
    trees: [],
    snail: [560, 66],
  },
};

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

function Snail({ at: [x, y] }: { at: [number, number] }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-20 10H22C27 10 28 -6 24 -8S17 -2 13 3L-20 10Z" fill="#82e1ad" />
      <path d="M22 -6L20 -15M25 -6L28 -15" stroke="#82e1ad" strokeWidth="2" />
      <circle cx="0" cy="-3" r="11" fill="#ff7544" />
      <path d="M0 -3m-6 0a6 6 0 1 1 6 6a4 4 0 1 1 3 -7" fill="none" stroke="#fff1ca" strokeWidth="2" />
      <rect x="28" y="-5" width="16" height="11" rx="1" fill="#79daff" />
      <path d="M28 -5L36 1L44 -5" fill="none" stroke="#3655cb" />
      <circle cx="36" cy="1" r="2.5" fill="#ff395d" />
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
  const { sky, sun, horizon, far, near, water, trees, hills = FAR, snail } = scenes[courseId];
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
      {snail && <Snail at={snail} />}
    </svg>
  );
}
