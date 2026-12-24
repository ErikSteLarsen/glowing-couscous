/**
 * Virtual course for the ride screen's entertainment view: looping courses
 * and a simple point-mass bike model, so the rider's watts become speed along it.
 * Pure module (no DOM); the view owns rendering, timing and persistence.
 */

import type { RealRoute } from './real-route.ts';
import { REAL_ROUTES, type RealRouteId } from './real-routes.ts';

export type VirtualCourse = {
  name: string;
  lengthM: number;
  /** Smoothed elevation sampled every `resolutionM` metres around the loop (index 0 is the start). */
  elevationM: Float32Array;
  /** Gradient as a fraction (0.06 is 6 %) at the same samples. */
  gradient: Float32Array;
  resolutionM: number;
  /** Heading harmonics, each a positive peak angle in radians and a whole number of cycles per lap. */
  bends?: ReadonlyArray<readonly [angle: number, cycles: number]>;
  /** A real road instead of invented bends: a closed line that ends each lap where it began. */
  road?: Road;
  minElevationM: number;
  maxElevationM: number;
};

type Road = {
  /** Change in heading per metre at every `resolutionM`, straight in between. */
  curvature: Float64Array;
  /** Heading at the same places, plus one more for the end of the lap. */
  heading: Float64Array;
  /** Heading gained in one lap, a whole number of turns. */
  turn: number;
  tightest: number;
};

/** [distance m, elevation m] control points; the last point closes the loop at the start's elevation. */
const LAKESIDE_LOOP_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, 120], [150, 124], [350, 118], [610, 126], [860, 119], [1030, 122],
  // Lakeshore rollers.
  [1200, 118], [1500, 125], [1800, 119], [2100, 126], [2400, 120], [2700, 127], [3000, 121],
  // A pair of short ramps with a recovery before the long climb.
  [3310, 137], [3630, 122], [3890, 133], [4200, 122], [4500, 126],
  // The climb: about 1.5 km at 5.5–6.5 %.
  [5000, 155], [5500, 187], [6000, 215], [6300, 217],
  // Descent back to the lake.
  [6800, 196], [7400, 166], [8000, 139], [8400, 131],
  // Two rolling headlands, then an easy run back to the lap line.
  [8930, 124], [9310, 142], [9690, 123], [10200, 126],
  [10500, 138], [10900, 121], [11400, 121], [12000, 120],
];

/**
 * Builds a course from control points: linear between points, then smoothed with a
 * wrap-around moving average so gradients change gradually instead of in steps.
 */
export function createCourse(name: string, points: ReadonlyArray<readonly [number, number]>, resolutionM = 10, smoothingM = 160): VirtualCourse {
  const lengthM = points[points.length - 1][0];
  const count = Math.round(lengthM / resolutionM);
  const raw = new Float32Array(count);
  let segment = 0;
  for (let i = 0; i < count; i++) {
    const d = i * resolutionM;
    while (segment < points.length - 2 && points[segment + 1][0] <= d) segment++;
    const [d0, e0] = points[segment];
    const [d1, e1] = points[segment + 1];
    raw[i] = e0 + ((e1 - e0) * (d - d0)) / (d1 - d0);
  }
  const half = Math.max(1, Math.round(smoothingM / resolutionM / 2));
  const elevationM = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let sum = 0;
    for (let k = -half; k <= half; k++) sum += raw[(i + k + count) % count];
    elevationM[i] = sum / (2 * half + 1);
  }
  return { name, lengthM, ...profile(elevationM, resolutionM) };
}

function profile(elevationM: Float32Array, resolutionM: number) {
  const count = elevationM.length;
  const gradient = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    gradient[i] = (elevationM[(i + 1) % count] - elevationM[(i - 1 + count) % count]) / (2 * resolutionM);
  }
  let minElevationM = Infinity;
  let maxElevationM = -Infinity;
  for (const e of elevationM) {
    minElevationM = Math.min(minElevationM, e);
    maxElevationM = Math.max(maxElevationM, e);
  }
  return { elevationM, gradient, resolutionM, minElevationM, maxElevationM };
}

export const lakesideLoop: VirtualCourse = {
  ...createCourse('Lakeside Loop', LAKESIDE_LOOP_POINTS, 5, 90),
  bends: [[0.65, 53], [0.24, 17], [0.15, 7]],
};

/** An almost flat river loop: gentle drags under 2 %, about 25 m of climbing per lap. */
const RIVERSIDE_FLATS_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, 20], [1500, 22], [2100, 30], [2700, 29], [3500, 24], [4300, 26], [5000, 33],
  [5500, 34], [6300, 27], [7200, 25], [8000, 29], [8600, 27], [9300, 22], [10000, 20],
];

const riversideFlats: VirtualCourse = {
  ...createCourse('Riverside Flats', RIVERSIDE_FLATS_POINTS),
  bends: [[0.45, 39], [0.27, 11]],
};

/** Rolling between famous places, with short ramps up to 6.5 %. */
const WORLD_TOUR_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, 45], [300, 48], [700, 44], [900, 46], [1300, 70], [1500, 72], [1800, 57], [2100, 63], [2450, 49], [2700, 44],
  [3000, 50], [3300, 50], [3600, 44], [4000, 70], [4150, 73], [4500, 52], [4700, 44], [5100, 46], [5400, 43], [5850, 72],
  [6000, 75], [6300, 57], [6550, 42], [6900, 45], [7200, 43], [7500, 58], [7750, 61], [8100, 44], [8400, 47], [8700, 42], [9000, 45],
];

const worldTour: VirtualCourse = {
  ...createCourse('World Tour', WORLD_TOUR_POINTS, 5, 120),
  bends: [[0.5, 25], [0.22, 9], [0.1, 4]],
};

const ROAD_STEP_M = 4;
/** The characters the map builder counts with, lowest first. */
const DIGITS = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter((c) => !'\'\\`$'.includes(c)).join('');

function realCourse({ name, road: { lengthM, heading: start, turn, startM, curves, climbs, climbCm = 1 } }: RealRoute): VirtualCourse {
  const count = lengthM / ROAD_STEP_M, base = DIGITS.length;
  const digit = new Map([...DIGITS].map((c, i) => [c, i]));
  const elevationM = new Float32Array(count);
  const curvature = new Float64Array(count), heading = new Float64Array(count + 1);
  let centimetres = Math.round(startM * 100);
  for (let i = 0; i < count; i++) {
    elevationM[i] = centimetres / 100;
    centimetres += (digit.get(climbs[i])! - base / 2) * climbCm;
    curvature[i] = (digit.get(curves[2 * i])! * base + digit.get(curves[2 * i + 1])! - (base * base) / 2) * 2.5e-5;
  }
  heading[0] = start;
  for (let i = 0; i < count; i++) heading[i + 1] = heading[i] + (ROAD_STEP_M / 2) * (curvature[i] + curvature[(i + 1) % count]);
  // Rounding leaves a hair's breadth of heading over; spread it so laps join.
  const spare = (start + turn - heading[count]) / lengthM;
  for (let i = 0; i <= count; i++) {
    heading[i] += spare * i * ROAD_STEP_M;
    if (i < count) curvature[i] += spare;
  }
  const tightest = curvature.reduce((most, k) => Math.max(most, Math.abs(k)), 0);
  return { name, lengthM, ...profile(elevationM, ROAD_STEP_M), road: { curvature, heading, turn, tightest } };
}

export type CourseId = 'lakeside' | 'riverside' | 'world' | RealRouteId;
type Course = VirtualCourse & { id: CourseId; description: string; credit?: string };

const CREDIT = 'Map data © OpenStreetMap contributors. Heights © Kartverket.';
const realCourses = Object.fromEntries(Object.entries(REAL_ROUTES).map(([id, route]) =>
  [id, { ...realCourse(route), id, description: route.description, credit: CREDIT }])) as Record<RealRouteId, Course>;

/** The routes a rider can choose. Every indoor ride is ridden on one of them. */
export const COURSES: Record<CourseId, Course> = {
  lakeside: { ...lakesideLoop, id: 'lakeside', description: 'Four short hills around a 1.5 km climb at 6 %.' },
  riverside: { ...riversideFlats, id: 'riverside', description: 'Almost flat along the river. Gentle drags under 2 %.' },
  world: { ...worldTour, id: 'world', description: 'Lisbon to London by way of the pyramids, an Alpine pass and Sydney.' },
  ...realCourses,
};

// A checkpoint without a revision started on the original routes. Its next sample
// must use the same elevation as its last sample, even when the rider is stationary.
export type CourseSelection = { id: CourseId; revision?: 2 };
const originalCourses: typeof COURSES = {
  lakeside: {
    id: 'lakeside',
    description: 'Lakeshore rollers and one 1.5 km climb at 6 %.',
    ...createCourse('Lakeside Loop', [
      [0, 120], [800, 121], [1200, 118], [1500, 125], [1800, 119], [2100, 126], [2400, 120],
      [2700, 127], [3000, 121], [3600, 122], [4200, 124], [4500, 126], [5000, 155], [5500, 187],
      [6000, 215], [6300, 217], [6800, 196], [7400, 166], [8000, 139], [8400, 131],
      [9000, 127], [9600, 130], [10200, 125], [10800, 123], [11400, 121], [12000, 120],
    ]),
  },
  riverside: { ...COURSES.riverside, bends: undefined },
  world: COURSES.world,
  ...realCourses,
};

export function courseForRide({ id, revision }: CourseSelection) {
  return revision === 2 ? COURSES[id] : originalCourses[id];
}

export const DEFAULT_COURSE_ID: CourseId = 'lakeside';

export function isRealRoute(id: CourseId): id is RealRouteId {
  return Object.hasOwn(REAL_ROUTES, id);
}

export function isCourseId(value: unknown): value is CourseId {
  return typeof value === 'string' && Object.hasOwn(COURSES, value);
}

/** Climbing in one lap, metres: the sum of rises along the smoothed profile. */
export function lapClimbM(course: VirtualCourse): number {
  let gain = 0;
  for (let i = 1; i <= course.elevationM.length; i++) {
    const rise = course.elevationM[i % course.elevationM.length] - course.elevationM[i - 1];
    if (rise > 0) gain += rise;
  }
  return gain;
}

/** Position within the loop, 0 ≤ result < length, for any (also negative) distance. */
export function lapDistance(distanceM: number, course: VirtualCourse = lakesideLoop): number {
  const d = distanceM % course.lengthM;
  return d < 0 ? d + course.lengthM : d;
}

function roadStep(distanceM: number, course: VirtualCourse) {
  const metre = lapDistance(distanceM, course), i = Math.floor(metre / course.resolutionM);
  return { i, metres: metre - i * course.resolutionM };
}

/** Road heading in radians clockwise from −Z, as a function of distance along the road. */
export function headingAt(distanceM: number, course: VirtualCourse): number {
  if (course.road) {
    const { curvature, heading, turn } = course.road;
    const { i, metres } = roadStep(distanceM, course);
    const a = curvature[i], b = curvature[(i + 1) % curvature.length];
    return turn * Math.floor(distanceM / course.lengthM) + heading[i] + a * metres + ((b - a) * metres * metres) / (2 * course.resolutionM);
  }
  const phase = (2 * Math.PI * lapDistance(distanceM, course)) / course.lengthM;
  let heading = 0;
  for (const [angle, cycles] of course.bends ?? []) heading += angle * Math.sin(phase * cycles);
  return heading;
}

/** Signed change in heading per metre, positive on a right bend. */
export function curvatureAt(distanceM: number, course: VirtualCourse): number {
  if (course.road) {
    const { curvature } = course.road, { i, metres } = roadStep(distanceM, course);
    return curvature[i] + ((curvature[(i + 1) % curvature.length] - curvature[i]) * metres) / course.resolutionM;
  }
  const rate = (2 * Math.PI) / course.lengthM;
  const phase = rate * lapDistance(distanceM, course);
  let curvature = 0;
  for (const [angle, cycles] of course.bends ?? []) curvature += angle * cycles * rate * Math.cos(phase * cycles);
  return curvature;
}

function sample(values: Float32Array, distanceM: number, course: VirtualCourse): number {
  const x = lapDistance(distanceM, course) / course.resolutionM;
  const i = Math.floor(x);
  const t = x - i;
  const a = values[i % values.length];
  const b = values[(i + 1) % values.length];
  return a + (b - a) * t;
}

/** Elevation in metres at a distance along the course; wraps around the loop. */
export function elevationAt(distanceM: number, course: VirtualCourse = lakesideLoop): number {
  return sample(course.elevationM, distanceM, course);
}

/** Gradient as a fraction (0.06 is 6 %) at a distance along the course; wraps around the loop. */
export function gradientAt(distanceM: number, course: VirtualCourse = lakesideLoop): number {
  return sample(course.gradient, distanceM, course);
}

/** Down-sampled elevation profile for a mini map: `points` evenly spaced samples covering one lap. */
export function courseProfile(points = 120, course: VirtualCourse = lakesideLoop): Array<{ distanceM: number; elevationM: number }> {
  return Array.from({ length: points }, (_, i) => {
    const distanceM = (i / (points - 1)) * course.lengthM;
    return { distanceM, elevationM: elevationAt(distanceM, course) };
  });
}

/**
 * One lap seen from above: closed, flat [x right, y down] pairs in metres every `stepM`, from the start line.
 * A real road keeps its true shape with north up. The invented routes never come back to where they began,
 * so theirs is curled into an uneven loop: bends and distances stay in order, but the overall shape is made up.
 */
export function courseOutline(course: VirtualCourse, stepM = 20): number[] {
  const count = Math.round(course.lengthM / stepM);
  const points = [0, 0];
  let x = 0, y = 0;
  for (let i = 0; i < count; i++) {
    const metre = (i + 0.5) * stepM, lap = (2 * Math.PI * metre) / course.lengthM;
    const loop = course.road ? 0 : lap + 0.5 * Math.sin(2 * lap) + 0.35 * Math.sin(3 * lap + course.lengthM);
    const angle = headingAt(metre, course) + loop;
    points.push(x += Math.sin(angle) * stepM, y -= Math.cos(angle) * stepM);
  }
  // Spread what is missing over the lap, so it closes exactly.
  for (let i = 0; i <= count; i++) {
    points[2 * i] -= (x * i) / count;
    points[2 * i + 1] -= (y * i) / count;
  }
  return points;
}

export type RiderPhysics = {
  /** Rider plus bike, kg. */
  massKg: number;
  rollingResistance: number;
  /** Drag area on the hoods, m². Other riding positions scale it slightly (see `dragAreaFactor`). */
  dragAreaM2: number;
  /** Rotating wheels add this much effective mass when speeding up or slowing down, kg. */
  wheelInertiaKg: number;
  airDensity: number;
  drivetrainEfficiency: number;
  /** Propulsive force is computed at no less than this speed, so starting from rest stays finite. */
  minPropulsionSpeedMps: number;
  /** Largest integration step, seconds. */
  maxStepSec: number;
  /** A longer gap (a hidden tab) is simulated for at most this long. */
  maxSimulatedSec: number;
};

/** Bike weight added to the rider's body weight. */
export const BIKE_MASS_KG = 9;
const DEFAULT_RIDER_MASS_KG = 75;

const defaultRiderPhysics: RiderPhysics = {
  massKg: DEFAULT_RIDER_MASS_KG + BIKE_MASS_KG,
  rollingResistance: 0.004,
  dragAreaM2: 0.32,
  wheelInertiaKg: 1.5,
  airDensity: 1.225,
  drivetrainEfficiency: 0.97,
  minPropulsionSpeedMps: 1,
  maxStepSec: 1 / 30,
  maxSimulatedSec: 5,
};

/** Physics for a rider of `riderKg` body weight on the standard bike. */
export function riderPhysics(riderKg: number | null | undefined): RiderPhysics {
  const kg = typeof riderKg === 'number' && Number.isFinite(riderKg) && riderKg >= 30 && riderKg <= 250 ? riderKg : DEFAULT_RIDER_MASS_KG;
  return { ...defaultRiderPhysics, massKg: kg + BIKE_MASS_KG };
}

const GRAVITY = 9.81;

export type RiderState = {
  /** Total distance ridden on the course, metres (not wrapped). */
  distanceM: number;
  speedMps: number;
};

export function createRiderState(distanceM = 0, speedMps = 0): RiderState {
  return { distanceM: Math.max(0, distanceM), speedMps: Math.max(0, speedMps) };
}

/**
 * Where riding positions start, shared by the drag model and the rider drawing so the two agree.
 * Speeds in m/s, gradients as fractions, power relative to body weight in W/kg.
 */
export const POSITION_THRESHOLDS = {
  /** Pedalling at 25 km/h or more: hands on the drops. */
  dropsSpeedMps: 25 / 3.6,
  /** Freewheeling downhill at 45 km/h or more: tucked. */
  tuckSpeedMps: 45 / 3.6,
  tuckGradient: -0.015,
  /** Below this the rider counts as freewheeling. */
  pedallingWatts: 15,
  /** From 4 % the rider climbs seated with hands on the tops (while slower than 29 km/h). */
  climbGradient: 0.04,
  climbMaxSpeedMps: 29 / 3.6,
  /** On 5 % or more, 4.5 W/kg or a surge brings the rider out of the saddle. */
  standGradient: 0.05,
  standWattsPerKg: 4.5,
  /** Anywhere, 9 W/kg is a sprint, out of the saddle. */
  sprintWattsPerKg: 9,
} as const;

/** Drag area relative to the hoods, per riding position. Kept close together on purpose: position matters a little. */
const POSITION_DRAG = { drops: 0.94, tuck: 0.9, climb: 1.03, standing: 1.07 } as const;

function ramp(edge0: number, edge1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * How the drag area changes with riding position: a smooth function of speed, gradient and power,
 * so the recorder (one step a second) and the view (every frame) see the same physics without
 * any position state. 1 is the hoods; the range is about 0.9 (tucked) to 1.07 (out of the saddle).
 */
export function dragAreaFactor(speedMps: number, powerWatts: number, gradient: number, riderKg: number): number {
  const t = POSITION_THRESHOLDS;
  const wattsPerKg = Math.max(0, powerWatts) / riderKg;
  const pedalling = ramp(t.pedallingWatts * 0.5, t.pedallingWatts * 1.5, powerWatts);
  let factor = 1;
  factor += (POSITION_DRAG.drops - factor) * pedalling * ramp(t.dropsSpeedMps - 1, t.dropsSpeedMps + 0.5, speedMps);
  factor += (POSITION_DRAG.tuck - factor) * (1 - pedalling) * ramp(t.tuckSpeedMps - 1, t.tuckSpeedMps + 0.5, speedMps) * ramp(-0.005, t.tuckGradient, gradient);
  factor += (POSITION_DRAG.climb - factor) * ramp(t.climbGradient - 0.01, t.climbGradient, gradient) * (1 - ramp(t.climbMaxSpeedMps - 1, t.climbMaxSpeedMps, speedMps));
  const standing = Math.max(
    ramp(t.standGradient - 0.01, t.standGradient, gradient) * ramp(t.standWattsPerKg - 0.5, t.standWattsPerKg, wattsPerKg),
    ramp(t.sprintWattsPerKg - 1, t.sprintWattsPerKg, wattsPerKg),
  );
  factor += (POSITION_DRAG.standing - factor) * standing;
  return factor;
}

/** Net acceleration in m/s² at a speed, power and gradient. */
export function acceleration(speedMps: number, powerWatts: number, gradient: number, physics: RiderPhysics = defaultRiderPhysics): number {
  const { massKg: m, rollingResistance, dragAreaM2, airDensity, drivetrainEfficiency, minPropulsionSpeedMps, wheelInertiaKg } = physics;
  const angle = Math.atan(gradient);
  const power = Math.max(0, powerWatts);
  const propulsion = (drivetrainEfficiency * power) / Math.max(speedMps, minPropulsionSpeedMps);
  const rolling = speedMps > 0 ? rollingResistance * m * GRAVITY * Math.cos(angle) : 0;
  const climbing = m * GRAVITY * Math.sin(angle);
  const dragArea = dragAreaM2 * dragAreaFactor(speedMps, power, gradient, m - BIKE_MASS_KG);
  const drag = 0.5 * airDensity * dragArea * speedMps * speedMps;
  return (propulsion - rolling - climbing - drag) / (m + wheelInertiaKg);
}

// Aim for a ~23° lean at the apex. Work backwards from each bend's speed
// using v² = u² + 2as, allowing 1.5 m/s² of deceleration on approach.
const LATERAL_ACCELERATION = 0.43 * GRAVITY;
const APPROACH_DECELERATION = 1.5;
const BRAKE_RESPONSE_SEC = 0.5;

function applyCornerBraking(state: RiderState, course: VirtualCourse, accelerationMps2: number): number {
  // The harmonics of invented bends all align at the start, so none is tighter.
  const tightest = course.road?.tightest ?? curvatureAt(0, course);
  if (!tightest) return accelerationMps2;
  const predictedSpeed = state.speedMps + accelerationMps2 * BRAKE_RESPONSE_SEC;
  if (predictedSpeed ** 2 * tightest < LATERAL_ACCELERATION) return accelerationMps2;
  let limitSquared = Infinity;
  for (let ahead = 0; ahead <= 60; ahead += 5) {
    const curvature = Math.abs(curvatureAt(state.distanceM + ahead, course));
    limitSquared = Math.min(limitSquared, LATERAL_ACCELERATION / curvature + 2 * APPROACH_DECELERATION * ahead);
  }
  // Ease toward the limit over half a second, even if we entered too fast.
  const limit = (Math.sqrt(limitSquared) - state.speedMps) / BRAKE_RESPONSE_SEC;
  return Math.min(accelerationMps2, Math.max(-3, limit));
}

const STOP_DECELERATION = 1.8;
const FREEWHEEL_GRADIENT = -0.02;

/** Whether a rider who has not pushed for `unpoweredSec` stops, or still freewheels down a descent. */
export function stopsRiding(unpoweredSec: number, gradient: number): boolean {
  return unpoweredSec >= (gradient < FREEWHEEL_GRADIENT ? 10 : 3);
}

/**
 * Advances the rider by `dtSec` at a constant power, in sub-steps of at most
 * `maxStepSec` so the result does not depend on the frame rate. Gaps longer than
 * `maxSimulatedSec` are cut short. Mutates and returns `state`; speed never goes
 * below zero (a rider without power on a climb stops rather than rolling back).
 * `unpoweredSec` is how long the rider has given no power: after a moment they brake to a stop.
 */
export function step(state: RiderState, powerWatts: number, dtSec: number, course: VirtualCourse = lakesideLoop, physics: RiderPhysics = defaultRiderPhysics, unpoweredSec = 0): RiderState {
  const duration = Math.min(Math.max(0, Number.isFinite(dtSec) ? dtSec : 0), physics.maxSimulatedSec);
  if (duration === 0) return state;
  const power = Number.isFinite(powerWatts) ? Math.max(0, powerWatts) : 0;
  const steps = Math.ceil(duration / physics.maxStepSec);
  const h = duration / steps;
  for (let i = 0; i < steps; i++) {
    const gradient = gradientAt(state.distanceM, course);
    const free = acceleration(state.speedMps, power, gradient, physics);
    const a = power === 0 && stopsRiding(unpoweredSec, gradient) ? Math.min(free, -STOP_DECELERATION) : free;
    const speed = Math.max(0, state.speedMps + applyCornerBraking(state, course, a) * h);
    state.distanceM += (state.speedMps + speed) * 0.5 * h;
    state.speedMps = speed;
  }
  return state;
}
