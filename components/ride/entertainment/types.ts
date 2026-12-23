import type { RideTarget } from '@/components/ride/PowerTarget';
import type { RideReading } from '@/lib/ride/recorder';
import type { CourseSelection } from '@/lib/ride/virtual-course';

/** Where the recorder has the rider on the route, as of its last recorded second. */
export type RideCoursePosition = CourseSelection & {
  /** The rider's place on the road (`roadM`): what scenery, map and gradient follow. */
  distanceM: number;
  /** How much of `distanceM` is from being moved along the road; `distanceM - roadShiftM` is the rider's own distance. */
  roadShiftM: number;
  speedMps: number;
  /** Body weight the ride's bike model uses, kg; null before the recording has a course. */
  riderKg: number | null;
  /** Whole seconds without power; after a few the rider brakes to a stop. */
  unpoweredSec: number;
  /** Wall-clock time (Date.now) of that second; null while paused or before the start. */
  atMs: number | null;
};

/** What the active ride screen hands to an entertainment view. Updated about four times a second. */
export type EntertainmentRide = {
  sessionId: number;
  /** The signed-in account, for per-account storage such as Recently played. */
  userId: number;
  status: 'running' | 'paused';
  /** A dialog (Connections, the phone's More controls sheet) covers the stage. */
  obscured: boolean;
  /** Latest live sensor reading (null fields when a sensor is missing). */
  reading: RideReading;
  /** Three-second average power, the number the ride screen shows as "Now". */
  threeSecondPowerWatts: number | null;
  ftpWatts: number | null;
  showHeart: boolean;
  showCadence: boolean;
  /** What the trainer or the block asks for, null when the rider rides free. */
  target: RideTarget | null;
  workout: {
    number: number;
    count: number;
    label: string;
    leftSec: number;
    progress: number;
    color: string;
    target: number | string | null;
    next: { label: string; durationSec: number; target: number | string | null } | null;
  } | null;
  course: RideCoursePosition;
};

export type EntertainmentMode = 'youtube' | 'course';

/** Whether leaving the current view now would interrupt something (a video playing, a course under way). */
export type ActivityCheck = () => boolean;

/** A view registers its check while it is mounted. */
export type TrackActivity = (check: ActivityCheck | null) => void;
