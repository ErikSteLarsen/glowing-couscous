import type { RideReading } from '@/lib/ride/recorder';
import type { CourseSelection } from '@/lib/ride/virtual-course';

/** Where the recorder has the rider on the route, as of its last recorded second. */
export type RideCoursePosition = CourseSelection & {
  distanceM: number;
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
  /** Current power target in watts (ERG or plan), null when the block has none. */
  targetWatts: number | null;
  ergOn: boolean;
  /** "on", "under", "over" or "none", matching the ride screen's deviation tone. */
  tone: 'on' | 'under' | 'over' | 'none';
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
