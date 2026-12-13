'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronUp, CircleMinus, CirclePlus, Ellipsis, Maximize, Minimize, Minus, Pause, Play, Plus, Popcorn, SkipBack, SkipForward, Square } from 'lucide-react';
import { BackLink, buttonFocusClassName, getSegmentedChoiceClassName, getSwitchOptionClassName, iconButtonClassName, pageHeadingClassName, primaryButtonClassName, secondaryButtonClassName, switchTrackClassName } from '@/components/ui';
import type { BackTarget } from '@/lib/app-navigation';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { DiscardRideDialog } from '@/components/ride/DiscardRideDialog';
import { MAX_ACTIVITY_IMPORT_DURATION_SEC } from '@/lib/activity-import-limits';
import { formatDistance } from '@/lib/format-distance';
import { intensityColor } from '@/lib/intensity-color';
import { RideDeviceManager } from '@/lib/ride/bluetooth';
import { currentBluetoothBlocker, currentBluetoothCaution, type BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { cadenceTargetChip, cadenceTargetHint, planHasPowerTargets, planSignature, stepWattsText, targetWattsAt, type RidePlan } from '@/lib/ride/ride-plan';
import { decideTrainerCommand, trainerCommandStepIndex, type LastTrainerCommand } from '@/lib/ride/trainer-command';
import { complianceTone, planPositionSec, powerBuckets, rideTimelineBuckets, rideTimelinePlan, shortDuration, stepIntensityZone } from '@/lib/ride/ride-chart';
import { riddenBlockLabel, summarizeRideStructure, type RiddenStep } from '@/lib/ride/ride-execution';
import { RiddenWorkoutFacts } from '@/components/ride/RiddenBlocksSummary';
import {
  advanceStep,
  previousStep,
  createFreeRideRecording,
  createRecording,
  currentLapStats,
  currentSegment,
  emptyReading,
  endWorkoutSegment,
  finishRecording,
  finishRideCheckpoint,
  FREE_GRADE_STEP,
  FREE_RIDE_TITLE,
  FREE_TRAINER_MODES,
  FREE_WATTS_STEP,
  freeRidePlan,
  isFreeTrainerMode,
  pauseRecording,
  recordedRideExecution,
  recordReading,
  restoreRecording,
  resumeRecording,
  setBias,
  setCourse,
  segmentOfLap,
  setErg,
  setFreeGrade,
  setFreeTrainerMode,
  setFreeWatts,
  startRecording,
  startWorkoutSegment,
  summarizeLaps,
  summarizeRecording,
  tick,
  toImportPayload,
  type FreeTrainerMode,
  type RideReading,
  type RideRecording,
} from '@/lib/ride/recorder';
import {
  createRideCheckpointWriter,
  downloadRideBackup,
  readStoredRides,
  RIDE_CLEANUP_FAILED,
  RIDE_IN_USE,
  RIDE_LOCK_UNAVAILABLE,
  RIDE_STORAGE_UNAVAILABLE,
  rideLocksAvailable,
  withRideLock,
  type StoredRide,
} from '@/lib/ride/recording-store';
import type { RideWorkout } from '@/lib/ride/ride-workout-service';
import type { ExecutionStep } from '@/lib/athlete-execution';
import { parseBackOrigin, withBackOrigin } from '@/lib/app-navigation';
import { RideSegmentStrip } from '@/components/ride/RideSegmentStrip';
import { RideWorkoutPicker, type PickedWorkout } from '@/components/ride/RideWorkoutPicker';
import { fetchRideWorkout } from '@/lib/ride/ride-workout-client';
import { WorkoutProfileChart } from './WorkoutProfileChart';
import { StravaPostAction } from '@/components/StravaPostAction';
import { EntertainmentStage, type YouTubeInbox } from '@/components/ride/entertainment/EntertainmentStage';
import { EntertainmentMenu } from '@/components/ride/entertainment/EntertainmentMenu';
import type { ActivityCheck, EntertainmentMode, EntertainmentRide, TrackActivity } from '@/components/ride/entertainment/types';
import { useYouTubeInbox, type IncomingYouTubeVideo } from '@/components/ride/entertainment/youtube/use-youtube-inbox';
import { RIDE_DEVICE_LABEL, RIDE_DEVICE_ROLES, RideDeviceControls, RideDeviceSetup, RideDeviceStatusButton } from '@/components/ride/RideDevices';
import { RideSetupPicker } from '@/components/ride/RideSetupPicker';
import { DEFAULT_COURSE_ID, isCourseId, type CourseId } from '@/lib/ride/virtual-course';
import { describeRideDistance } from '@/lib/ride/distance-model';

/** A step's zone color, matching the Ride chart; pauses stay neutral. */
function stepSwatchColor(step: Pick<RiddenStep, 'kind' | 'zone' | 'startWatts' | 'endWatts'> | undefined, ftpWatts: number | null): string {
  if (!step) return 'var(--text-muted)';
  return step.kind === 'pause' ? 'var(--text-muted)' : intensityColor(stepIntensityZone(step, ftpWatts));
}
const SAMPLE_INTERVAL_MS = 250;
const SAVE_RETRY_LIMIT = 5;
const subscribeNever = () => () => undefined;

const NO_ADAPTER: BluetoothBlocker = { reason: 'Bluetooth looks unavailable.', fix: 'Check that Bluetooth is on, then connect.', flags: [] };

/** True when the browser reports Bluetooth unavailable (no adapter, or blocked). Only a hint: Connect stays available. */
function useAdapterMissing(active: boolean) {
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const bluetooth = navigator.bluetooth;
    if (!active || typeof bluetooth?.getAvailability !== 'function') return;
    let current = true;
    const check = () => bluetooth.getAvailability!().then((available) => { if (current) setMissing(!available); }, () => undefined);
    check();
    bluetooth.addEventListener('availabilitychanged', check);
    return () => {
      current = false;
      bluetooth.removeEventListener('availabilitychanged', check);
    };
  }, [active]);
  return active && missing;
}
const PROFILE_FTP_HREF = '/profile#cycling';
const MORE_DATA_KEY = 'tempo.ride.moreData';
const PHONE_QUERY = '(width < 640px)';
const FREE_RIDE_PHONE_QUERY = '(width < 768px)';
const ENTERTAINMENT_KEY = 'tempo.ride.entertainment';

/** Off, or on with a chosen view. Remembered per browser. */
type EntertainmentSetting = 'off' | EntertainmentMode;
type SentVideo = { videoId: string; startSec?: number };
/** A change of view waiting for the rider's answer, with the video that asked for it, if any. */
type PendingSwitch = { to: EntertainmentSetting; video?: SentVideo };

const COURSE_KEY = 'tempo.ride.route';

/** The route chosen last time, remembered per browser. */
function readCourse(): CourseId {
  try {
    const value = typeof window === 'undefined' ? null : window.localStorage.getItem(COURSE_KEY);
    return isCourseId(value) ? value : DEFAULT_COURSE_ID;
  } catch {
    return DEFAULT_COURSE_ID;
  }
}

function readEntertainment(): EntertainmentSetting {
  try {
    const value = typeof window === 'undefined' ? null : window.localStorage.getItem(ENTERTAINMENT_KEY);
    return value === 'youtube' || value === 'course' ? value : 'off';
  } catch {
    return 'off';
  }
}

function subscribeRideWidth(onChange: () => void) {
  const query = window.matchMedia(FREE_RIDE_PHONE_QUERY);
  const phone = window.matchMedia(PHONE_QUERY);
  query.addEventListener('change', onChange);
  phone.addEventListener('change', onChange);
  return () => {
    query.removeEventListener('change', onChange);
    phone.removeEventListener('change', onChange);
  };
}

type SaveState =
  | { kind: 'idle' }
  | { kind: 'saving'; attempt: number }
  | { kind: 'saved'; sessionId: number; note: string | null; activityId: number | null; title: string | null }
  | { kind: 'failed'; error: string };

function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = seconds % 60;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}` : `${minutes}:${String(rest).padStart(2, '0')}`;
}

const display = (value: number | null | undefined, digits = 0) => value === null || value === undefined ? '--' : value.toFixed(digits);

const TONE_VAR = { on: 'var(--ride-on)', over: 'var(--ride-over)', under: 'var(--ride-under)', none: 'var(--text)' } as const;

function subscribeFullscreen(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

const iconControlClassName = `inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--text-secondary)] transition-colors enabled:hover:bg-[var(--raised)] enabled:hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-40 ${buttonFocusClassName}`;

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="data inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-[var(--border-strong)] px-1.5 text-[11px] text-[var(--text)]">{children}</kbd>;
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">{label}</p>
      <p className="ride-numeral mt-1.5 truncate text-[clamp(1.375rem,1.1rem+0.9vw,2.25rem)]">
        {value}{unit ? <span className="ml-1 text-[0.45em] font-normal tracking-normal text-[var(--text-muted)]">{unit}</span> : null}
      </p>
    </div>
  );
}

/** A clock with its label underneath, so several in a row can't be mistaken for each other. */
function RideClock({ label, value, primary = false }: { label: string; value: string; primary?: boolean }) {
  return (
    <div className="flex flex-col-reverse gap-1 text-right">
      <dt className="whitespace-nowrap text-[12px] leading-none text-[var(--text-secondary)]">{label}</dt>
      <dd className={`ride-numeral !leading-none ${primary ? 'text-[1.75rem]' : 'text-xl !text-[var(--text-secondary)]'}`}>{value}</dd>
    </div>
  );
}

function ColumnHeading({ id, title, detail }: { id: string; title: string; detail?: string }) {
  return (
    <div className="mb-4 flex items-baseline gap-3">
      <h2 id={id} className="shrink-0 text-lg font-medium text-[var(--text)]">{title}</h2>
      {detail ? <p className="min-w-0 truncate text-sm text-[var(--text-secondary)]" title={detail}>{detail}</p> : null}
    </div>
  );
}

function ColumnClock({ value, detail }: { value: string; detail: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
      <span className="ride-numeral !leading-none text-[2.75rem] xl:text-[3.5rem]">{value}</span>
      <span className="text-base text-[var(--text-secondary)]">{detail}</span>
    </p>
  );
}

function RideMetric({ label, value, unit, size, color, hint }: {
  label: string;
  value: string;
  unit?: string;
  size: string;
  color?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-[var(--text-secondary)]">{label}</dt>
      <dd className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <span className={`ride-numeral !leading-none ${size}`} style={{ color }}>{value}</span>
        {unit ? <span className="text-sm text-[var(--text-muted)]">{unit}</span> : null}
        {hint}
      </dd>
    </div>
  );
}

function ProgressBar({ value, label, color = 'var(--brand)', className = 'h-2' }: { value: number; label: string; color?: string; className?: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className={`w-full overflow-hidden rounded-full bg-[var(--raised)] ${className}`}>
      <div className="ride-state-bar h-full rounded-full" style={{ width: `${percent}%`, background: color }} />
    </div>
  );
}

function switchConsequence(leavingVideo: boolean): string {
  if (!leavingVideo) return 'TempoBuilder keeps your place on the loop.';
  if (window.tempoDesktop) return 'It starts over when you come back.';
  return 'TempoBuilder keeps your place in it for this ride.';
}

function switchLabel({ to, video }: PendingSwitch): string {
  if (video) return 'Play the video';
  if (to === 'youtube') return 'Switch to YouTube';
  return to === 'course' ? 'Switch to the course' : 'Back to data only';
}

const FREE_RIDE_KEY = 'tempo.ride.free';
const CONNECT_TRAINER = 'Connect a controllable trainer';
const NO_TRAINER_NOTE = 'Connect a smart trainer to control resistance. Your choice is kept.';
const FREE_MODE_LABELS: Record<FreeTrainerMode, string> = { free: 'No ERG', erg: 'ERG', incline: 'Incline' };

function readFreeSetting(): { freeTrainerMode: FreeTrainerMode; freeWatts?: number; freeGradePct?: number } {
  try {
    const value = JSON.parse(window.localStorage.getItem(FREE_RIDE_KEY) ?? 'null') as { mode?: unknown; gradePct?: unknown; erg?: unknown; watts?: unknown } | null;
    return {
      freeTrainerMode: isFreeTrainerMode(value?.mode) ? value.mode : value?.erg === true ? 'erg' : 'free',
      freeWatts: typeof value?.watts === 'number' ? value.watts : undefined,
      freeGradePct: typeof value?.gradePct === 'number' ? value.gradePct : undefined,
    };
  } catch {
    return { freeTrainerMode: 'free' };
  }
}

function rememberFreeSetting({ freeTrainerMode, freeGradePct, freeWatts }: RideRecording) {
  try { window.localStorage.setItem(FREE_RIDE_KEY, JSON.stringify({ mode: freeTrainerMode, gradePct: freeGradePct, watts: freeWatts })); } catch { /* preference only */ }
}

type TrainerAdjustment = { label: string; step: string; value: string };

function TrainerStepper({ adjustment, onAdjust, compact = false, setup = false }: {
  adjustment: TrainerAdjustment;
  onAdjust: (delta: number) => void;
  compact?: boolean;
  setup?: boolean;
}) {
  const { label, step, value } = adjustment;
  const title = setup ? label : `${label} (+ / −)`;
  const controlClass = compact ? `${iconButtonClassName} !size-11 !border-transparent` : `${iconControlClassName} max-md:size-11`;
  const Decrease = compact ? CircleMinus : Minus;
  const Increase = compact ? CirclePlus : Plus;
  return (
    <div role="group" aria-label={label} title={title} className={compact ? 'flex items-center' : 'flex items-center gap-1'}>
      <button type="button" className={controlClass} onClick={() => onAdjust(-1)} aria-label={`Decrease ${label} ${step}`} aria-keyshortcuts={setup ? undefined : '-'}>
        <Decrease aria-hidden="true" size={compact ? 18 : 15} strokeWidth={1.6} />
      </button>
      <span className={`data whitespace-nowrap text-center font-medium text-[var(--text)] ${compact ? 'min-w-11 text-base' : 'min-w-16 text-sm'}`} aria-live="polite" aria-label={`${label} ${value}`}>{value}</span>
      <button type="button" className={controlClass} onClick={() => onAdjust(1)} aria-label={`Increase ${label} ${step}`} aria-keyshortcuts={setup ? undefined : '+'}>
        <Increase aria-hidden="true" size={compact ? 18 : 15} strokeWidth={1.6} />
      </button>
    </div>
  );
}

/**
 * The ride screen. One recording spans the whole ride: it opens in `workout`, or in free ride when that is null, and
 * the rider can end a workout and keep riding free, or start a workout in the middle of a free ride. Saving files every
 * segment as one activity. The server chooses where to file it and credits workouts that meet the completion threshold.
 */
export function RideClient({ userId, workout: initialWorkout, ftpWatts, back, linkOrigin, heartRateMaxBpm }: {
  userId: number;
  /** The workout the ride opens in; null opens a free ride. */
  workout: RideWorkout | null;
  ftpWatts: number | null;
  back: BackTarget;
  /** Where links to the saved workout return to. */
  linkOrigin: { from: string | null };
  heartRateMaxBpm: number | null;
}) {
  const initialSessionId = initialWorkout?.sessionId ?? null;
  const freePlan = useMemo(() => freeRidePlan(ftpWatts), [ftpWatts]);
  // Workouts this ride can follow, by session; a workout started mid-ride is added before its segment begins.
  const [workouts, setWorkouts] = useState<ReadonlyMap<number, RideWorkout>>(() => new Map(initialWorkout ? [[initialWorkout.sessionId, initialWorkout]] : []));
  const workoutsRef = useRef(workouts);
  const addWorkout = useCallback((next: RideWorkout) => {
    const map = new Map(workoutsRef.current);
    map.set(next.sessionId, next);
    workoutsRef.current = map;
    setWorkouts(map);
  }, []);
  /** The plan the recorder follows: the open workout's, or in free ride the workout just before it (so B can go back into it). */
  const planFor = useCallback((current: RideRecording): RidePlan => {
    const segment = currentSegment(current);
    const followed = segment.kind === 'workout' ? segment : current.segments.at(-2);
    return (followed?.kind === 'workout' ? workoutsRef.current.get(followed.sessionId)?.plan : undefined) ?? freePlan;
  }, [freePlan]);
  const sessionHrefFor = useCallback((id: number) => withBackOrigin(`/athlete/session/${id}`, parseBackOrigin('session', linkOrigin.from ?? undefined)), [linkOrigin]);
  const newRecording = useCallback(() => {
    const remembered = readFreeSetting();
    if (initialWorkout) return createRecording(initialWorkout.sessionId, initialWorkout.title, initialWorkout.plan, remembered);
    return createFreeRideRecording(ftpWatts, remembered);
  }, [initialWorkout, ftpWatts]);
  const [manager] = useState(() => new RideDeviceManager());
  const devices = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot);
  const browserBlocker = useSyncExternalStore(subscribeNever, currentBluetoothBlocker, () => null);
  const bluetoothBlocker = browserBlocker ?? devices.blocker;
  const bluetoothCaution = useSyncExternalStore(subscribeNever, currentBluetoothCaution, () => null);
  const fullscreen = useSyncExternalStore(subscribeFullscreen, () => Boolean(document.fullscreenElement), () => false);
  const fullscreenSupported = useSyncExternalStore(subscribeNever, () => Boolean(document.fullscreenEnabled), () => false);
  // A free ride reads its remembered trainer setting here; the setup screen shows it only after hydration.
  const [recording, setRecording] = useState<RideRecording>(newRecording);
  const [recovered, setRecovered] = useState<(StoredRide & { compatible: boolean }) | null>(null);
  const [checkpointAccess, setCheckpointAccess] = useState<'checking' | 'ready' | 'busy' | 'unavailable' | 'degraded' | 'read-only'>('checking');
  const [accessAttempt, setAccessAttempt] = useState(0);
  const [checkpointFailed, setCheckpointFailed] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [savedCleanupError, setSavedCleanupError] = useState<string>();
  const [cleaningSavedCopy, setCleaningSavedCopy] = useState(false);
  const discarding = useRef(false);
  const [live, setLive] = useState<RideReading>(emptyReading);
  const [saveState, setSaveState] = useState<SaveState>({ kind: 'idle' });
  /** Confirms the switch to a workout picked during the ride. */
  const [startedNote, setStartedNote] = useState<string | null>(null);
  const recordingRef = useRef(recording);
  const checkpointWriter = useMemo(() => createRideCheckpointWriter(userId), [userId]);
  const lastCommandRef = useRef<LastTrainerCommand | null>(null);
  const pendingSaveRef = useRef<AbortController | null>(null);
  const savedRef = useRef(false);
  const connectionsRef = useRef<HTMLDialogElement>(null);
  const phoneSheetRef = useRef<HTMLDialogElement>(null);
  // Open dialogs cover the entertainment stage; YouTube pauses and hides its player meanwhile.
  const [connectionsOpen, setConnectionsOpen] = useState(false);
  // Brave reports unavailable while its setting is off, so its caution replaces the adapter hint.
  const adapterMissing = useAdapterMissing((connectionsOpen || (recording.status === 'ready' && !recovered)) && !bluetoothBlocker && !bluetoothCaution);
  const connectionsNotice = bluetoothBlocker ?? bluetoothCaution ?? (adapterMissing ? NO_ADAPTER : null);
  const connectionsCloseRef = useRef<HTMLButtonElement>(null);
  // A refusal replaces the device rows, including the focused Connect button.
  useEffect(() => {
    if (devices.blocker && connectionsRef.current?.open) connectionsCloseRef.current?.focus();
  }, [devices.blocker]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const openConnections = useCallback(() => {
    connectionsRef.current?.showModal();
    setConnectionsOpen(true);
  }, []);
  const finishDialogRef = useRef<HTMLDialogElement>(null);
  const [finishOpen, setFinishOpen] = useState(false);
  const openFinish = useCallback(() => {
    finishDialogRef.current?.showModal();
    setFinishOpen(true);
  }, []);
  const attachFinishDialog = useCallback((node: HTMLDialogElement | null) => {
    finishDialogRef.current = node;
    if (!node) setFinishOpen(false);
  }, []);
  const openSheet = useCallback(() => {
    phoneSheetRef.current?.showModal();
    setSheetOpen(true);
  }, []);
  // A layout swap (phone and desktop) unmounts an open dialog without a close event.
  const attachConnections = useCallback((node: HTMLDialogElement | null) => {
    connectionsRef.current = node;
    if (!node) setConnectionsOpen(false);
  }, []);
  const attachSheet = useCallback((node: HTMLDialogElement | null) => {
    phoneSheetRef.current = node;
    if (!node) setSheetOpen(false);
  }, []);
  const rideWidthQuery = currentSegment(recording).kind === 'free' ? FREE_RIDE_PHONE_QUERY : PHONE_QUERY;
  const isPhone = useSyncExternalStore(subscribeRideWidth, () => window.matchMedia(rideWidthQuery).matches, () => false);
  // The live view never renders on the server, so reading storage here cannot cause a hydration mismatch.
  const [moreData, setMoreData] = useState(() => {
    try { return typeof window !== 'undefined' && window.localStorage.getItem(MORE_DATA_KEY) === '1'; } catch { return false; }
  });
  const toggleMoreData = useCallback(() => setMoreData((open) => {
    try { window.localStorage.setItem(MORE_DATA_KEY, open ? '0' : '1'); } catch { /* preference only */ }
    return !open;
  }), []);

  // Like More data, entertainment only shows in the live view, which never renders on the server.
  const [entertainment, setEntertainmentState] = useState<EntertainmentSetting>(readEntertainment);
  const setEntertainment = useCallback((next: EntertainmentSetting) => {
    try { window.localStorage.setItem(ENTERTAINMENT_KEY, next); } catch { /* preference only */ }
    setEntertainmentState(next);
  }, []);
  // Turning it back on returns to the last view.
  const lastModeRef = useRef<EntertainmentMode | null>(entertainment === 'off' ? null : entertainment);
  useEffect(() => {
    if (entertainment !== 'off') lastModeRef.current = entertainment;
  }, [entertainment]);
  const [entertainmentMenuOpen, setEntertainmentMenuOpen] = useState(false);
  // The setup screen renders on the server, so remembered choices show only after hydration.
  const hydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [courseChoice, setCourseChoice] = useState<CourseId>(readCourse);
  const chooseCourse = useCallback((id: CourseId) => {
    try { window.localStorage.setItem(COURSE_KEY, id); } catch { /* preference only */ }
    setCourseChoice(id);
  }, []);

  // Leaving a video that plays or a course under way asks first.
  const activityRef = useRef<ActivityCheck | null>(null);
  const trackActivity = useCallback<TrackActivity>((check) => { activityRef.current = check; }, []);
  const switchDialogRef = useRef<HTMLDialogElement>(null);
  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);
  const attachSwitchDialog = useCallback((node: HTMLDialogElement | null) => {
    switchDialogRef.current = node;
    if (!node) setPendingSwitch(null);
  }, []);
  const requestEntertainment = useCallback((to: EntertainmentSetting, video?: SentVideo) => {
    if (to === entertainment) return;
    if (!activityRef.current?.()) {
      setEntertainment(to);
      return;
    }
    // Asked again (another video sent meanwhile): the dialog stays and takes the newer request.
    setPendingSwitch({ to, video });
    if (!switchDialogRef.current?.open) switchDialogRef.current?.showModal();
  }, [entertainment, setEntertainment]);
  const toggleEntertainment = useCallback(() => {
    if (entertainment !== 'off') requestEntertainment('off');
    else if (isPhone) setEntertainment('course');
    else if (lastModeRef.current) setEntertainment(lastModeRef.current);
    else setEntertainmentMenuOpen(true);
  }, [entertainment, isPhone, requestEntertainment, setEntertainment]);

  useEffect(() => () => pendingSaveRef.current?.abort(), []);

  const checkpoint = useCallback((next: RideRecording, force = false) => {
    if (discarding.current || checkpointAccess !== 'ready') return;
    void checkpointWriter.write(next, Date.now(), force)?.then((saved) => setCheckpointFailed(!saved));
  }, [checkpointAccess, checkpointWriter]);

  const commit = useCallback((next: RideRecording, persist = false) => {
    recordingRef.current = next;
    setRecording(next);
    checkpoint(next, persist);
  }, [checkpoint]);

  useEffect(() => {
    let cancelled = false;
    let release: () => void;
    const untilUnmount = new Promise<void>((resolve) => { release = resolve; });
    const loadCheckpoint = async (locked: boolean) => {
      if (cancelled) return;
      const { rides: [match], complete } = await readStoredRides(userId, initialSessionId);
      const segment = match ? currentSegment(match.recording) : null;
      let compatible = true;
      if (locked && complete && !cancelled && segment?.kind === 'workout' && match?.savedSessionId === undefined && match?.recording.status !== 'finished') {
        const known = workoutsRef.current.get(segment.sessionId) ?? await fetchRideWorkout(segment.sessionId).then((result) => result.ok ? result.workout : null);
        if (!cancelled && known && !workoutsRef.current.has(known.sessionId)) addWorkout(known);
        compatible = known != null && planSignature(known.plan) === segment.planSignature;
      }
      if (!cancelled) {
        setRecovered(match ? { ...match, compatible } : null);
        setCheckpointAccess(!locked ? 'read-only' : complete ? 'ready' : 'degraded');
      }
    };
    const load = rideLocksAvailable()
      ? withRideLock(userId, initialSessionId, async () => {
        await loadCheckpoint(true);
        await untilUnmount;
        // The clock's unmount cleanup queues its last snapshot before the lock is released.
        await checkpointWriter.flush();
        return true;
      })
      : loadCheckpoint(false);
    void load.then((owned) => {
      if (!cancelled && owned === null) setCheckpointAccess('busy');
    }).catch(() => {
      if (!cancelled) setCheckpointAccess('unavailable');
    });
    return () => {
      cancelled = true;
      release();
    };
  }, [accessAttempt, addWorkout, checkpointWriter, initialSessionId, userId]);

  useEffect(() => {
    manager.activate();
    return () => manager.dispose();
  }, [manager]);

  const status = recording.status;
  const active = status === 'running' || status === 'paused';

  // A YouTube video brought in from outside TempoBuilder (Send to TempoBuilder bookmark, a link sent to the
  // desktop app, a dropped or pasted link) turns on the YouTube view and waits there until the
  // view takes it. Desktop only: phones have no YouTube view.
  const [incomingVideo, setIncomingVideo] = useState<IncomingYouTubeVideo | null>(null);
  const incomingSeqRef = useRef(0);
  const deliverVideo = useCallback((video: SentVideo | null) => {
    incomingSeqRef.current += 1;
    setIncomingVideo({ seq: incomingSeqRef.current, videoId: video?.videoId ?? null, ...(video?.startSec ? { startSec: video.startSec } : {}) });
  }, []);
  const receiveVideo = useCallback((video: SentVideo | null) => {
    if (video && entertainment === 'course' && activityRef.current?.()) {
      requestEntertainment('youtube', video);
      return;
    }
    deliverVideo(video);
    if (video) setEntertainment('youtube');
  }, [deliverVideo, entertainment, requestEntertainment, setEntertainment]);
  const confirmSwitch = () => {
    if (!pendingSwitch) return;
    if (pendingSwitch.video) deliverVideo(pendingSwitch.video);
    setEntertainment(pendingSwitch.to);
    switchDialogRef.current?.close();
  };
  const takeIncomingVideo = useCallback((seq: number) => {
    setIncomingVideo((current) => (current?.seq === seq ? null : current));
  }, []);
  const { dragActive } = useYouTubeInbox(active && !isPhone, receiveVideo);
  const youTubeInbox = useMemo<YouTubeInbox>(
    () => ({ incoming: incomingVideo, onIncomingTaken: takeIncomingVideo, dragActive }),
    [incomingVideo, takeIncomingVideo, dragActive],
  );

  useEffect(() => {
    if (!active) return;
    const unsubscribe = manager.subscribeReadings((now) => {
      const current = recordingRef.current;
      if (current.status !== 'running') return;
      const next = recordReading(current, planFor(current), now, manager.getReading(now));
      if (next.timerSec !== current.timerSec || next.elapsedSec !== current.elapsedSec) {
        commit(next, next.status === 'finished');
      } else {
        recordingRef.current = next;
      }
    });
    const syncClock = (persist = false) => {
      const current = recordingRef.current;
      if (current.status !== 'running' && current.status !== 'paused') return;
      const now = Date.now();
      const reading = manager.getReading(now);
      if (!persist) setLive(reading);
      const next = tick(current, planFor(current), now, reading);
      if (next !== current || persist) commit(next, persist || next.status === 'finished');
    };
    const interval = window.setInterval(syncClock, SAMPLE_INTERVAL_MS);
    const onPageHide = () => syncClock(true);
    const onVisibility = () => syncClock(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      unsubscribe();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      const current = recordingRef.current;
      if (current.status === 'running' || current.status === 'paused') {
        const now = Date.now();
        const next = tick(current, planFor(current), now, manager.getReading(now));
        checkpoint(next, true);
      }
    };
  }, [active, checkpoint, commit, manager, planFor]);

  // Keep the screen awake while riding; the lock is dropped when the tab hides, so re-acquire.
  useEffect(() => {
    if (status !== 'running' || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    let requesting = false;
    const acquire = () => {
      if (document.visibilityState !== 'visible' || requesting || (lock && !lock.released)) return;
      requesting = true;
      void navigator.wakeLock.request('screen').then((sentinel) => {
        if (cancelled || document.visibilityState !== 'visible') return sentinel.release();
        lock = sentinel;
      }).catch(() => undefined).finally(() => { requesting = false; });
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release().catch(() => undefined);
    };
  }, [status]);

  // What the screen shows: the open workout and its plan, or free ride over the whole ride's timeline.
  const segment = currentSegment(recording);
  const freeRiding = segment.kind === 'free';
  const activeWorkout = segment.kind === 'workout' ? workouts.get(segment.sessionId) : undefined;
  const plan = useMemo(() => activeWorkout?.plan ?? freePlan, [activeWorkout, freePlan]);
  const steps = activeWorkout?.steps ?? [];
  const sessionTitle = segment.kind === 'workout' ? segment.title : FREE_RIDE_TITLE;
  // The server names the entry from the workouts it credits; until then the ride has no entry name to show.
  const savedTitle = saveState.kind === 'saved' ? saveState.title ?? workouts.get(saveState.sessionId)?.title ?? 'Ride' : 'Ride';
  const frameTitle = status === 'finished' ? savedTitle : sessionTitle;

  const { biasPct, ergEnabled, freeTrainerMode, freeWatts, freeGradePct } = recording;
  const gradeLabel = `${freeGradePct.toFixed(1)} %`;
  const powerLabel = `${freeWatts} W`;
  const slopeAdjustment = { label: 'Incline', step: '0.5%', value: gradeLabel };
  const freeAdjustment = freeTrainerMode === 'incline' ? slopeAdjustment
    : freeTrainerMode === 'erg' ? { label: 'ERG power', step: `${FREE_WATTS_STEP} W`, value: powerLabel } : null;
  const currentStep = freeRiding ? undefined : plan.steps[recording.stepIndex];
  const controlMode = currentStep?.controlMode;
  const commandStepIndex = trainerCommandStepIndex(recording.segments.length, recording.stepIndex);
  const targetWatts = freeRiding ? (ergEnabled ? recording.freeWatts : null) : targetWattsAt(currentStep, recording.stepElapsedSec, recording.biasPct);
  useEffect(() => {
    const decision = decideTrainerCommand({ status, biasPct, ergEnabled, freeTrainerMode, freeGradePct, commandStepIndex, targetWatts, controlMode }, lastCommandRef.current);
    if (!decision) return;
    lastCommandRef.current = decision.last;
    manager.setCommand(decision.command);
  }, [biasPct, commandStepIndex, controlMode, ergEnabled, freeGradePct, freeTrainerMode, manager, status, targetWatts]);

  const start = useCallback(() => {
    const current = recordingRef.current;
    if (current.sessionId === null) rememberFreeSetting(current);
    commit(startRecording(setCourse(current, courseChoice), planFor(current), Date.now()), true);
  }, [commit, planFor, courseChoice]);

  const togglePause = useCallback(() => {
    const current = recordingRef.current;
    const now = Date.now();
    if (current.status === 'running') commit(pauseRecording(current, planFor(current), now, manager.getReading(now)), true);
    else if (current.status === 'paused') commit(resumeRecording(current, planFor(current), now), true);
  }, [commit, manager, planFor]);

  const skip = useCallback(() => {
    const now = Date.now();
    commit(advanceStep(recordingRef.current, planFor(recordingRef.current), now, manager.getReading(now)), true);
  }, [commit, manager, planFor]);
  const goBack = useCallback(() => {
    const now = Date.now();
    commit(previousStep(recordingRef.current, planFor(recordingRef.current), now, manager.getReading(now)), true);
  }, [commit, manager, planFor]);
  const adjustTrainer = useCallback((delta: number) => {
    const now = Date.now();
    const current = tick(recordingRef.current, planFor(recordingRef.current), now, manager.getReading(now));
    const free = currentSegment(current).kind === 'free';
    // Without a trainer the choice is kept; the device manager applies it once one connects.
    if (!current.ergEnabled && current.freeTrainerMode === 'incline') {
      const next = setFreeGrade(current, current.freeGradePct + delta * FREE_GRADE_STEP);
      rememberFreeSetting(next);
      commit(next, current.status !== 'ready');
    } else if (current.ergEnabled && free) {
      const next = setFreeWatts(current, current.freeWatts + delta * FREE_WATTS_STEP);
      rememberFreeSetting(next);
      commit(next, current.status !== 'ready');
    } else if (current.ergEnabled && !free) {
      commit(setBias(current, current.biasPct + delta), true);
    } else {
      commit(current);
    }
  }, [commit, manager, planFor]);

  const chooseFreeMode = useCallback((mode: FreeTrainerMode) => {
    const now = Date.now();
    const current = tick(recordingRef.current, planFor(recordingRef.current), now, manager.getReading(now));
    if (currentSegment(current).kind !== 'free') {
      commit(current);
      return;
    }
    const next = setFreeTrainerMode(current, mode);
    rememberFreeSetting(next);
    commit(next, current.status !== 'ready');
  }, [commit, manager, planFor]);

  const toggleErgOrMode = useCallback(() => {
    const current = recordingRef.current;
    if (currentSegment(current).kind === 'free') {
      chooseFreeMode(FREE_TRAINER_MODES[(FREE_TRAINER_MODES.indexOf(current.freeTrainerMode) + 1) % FREE_TRAINER_MODES.length]);
    } else if (manager.getSnapshot().ergAvailable) {
      const now = Date.now();
      const caughtUp = tick(current, planFor(current), now, manager.getReading(now));
      commit(currentSegment(caughtUp).kind === 'workout' ? setErg(caughtUp, !caughtUp.ergEnabled) : caughtUp, true);
    }
  }, [chooseFreeMode, commit, manager, planFor]);

  const freeModeControl = (layout: 'setup' | 'desktop' | 'phone') => (
    <div
      role="group"
      aria-label="Trainer mode"
      aria-keyshortcuts={layout === 'setup' ? undefined : 'E'}
      className={layout === 'setup' ? 'flex flex-wrap gap-2' : `${switchTrackClassName} ${layout === 'phone' ? 'shrink-0 !flex-nowrap' : ''}`}
    >
      {FREE_TRAINER_MODES.map((mode) => {
        const selected = mode === freeTrainerMode;
        const modeClass = layout === 'setup'
          ? `${getSegmentedChoiceClassName(selected, 'default', 'content')} !min-h-11 !px-3 !bg-transparent ${selected ? '!border-[var(--brand)] !text-[var(--text)] shadow-[inset_0_0_0_1px_var(--brand)]' : '!border-[var(--border)] control-hover:!bg-[var(--raised)]'}`
          : `${getSwitchOptionClassName(selected)} ${layout === 'phone' ? '!min-h-11 min-w-11 !px-1' : '!min-h-9'}`;
        return (
          <button key={mode} type="button" className={modeClass} aria-pressed={selected} onClick={() => chooseFreeMode(mode)}>
            {layout === 'setup' && mode === 'erg' ? 'ERG at a set power' : FREE_MODE_LABELS[mode]}
          </button>
        );
      })}
    </div>
  );

  const pickerRef = useRef<HTMLDialogElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const attachPicker = useCallback((node: HTMLDialogElement | null) => {
    pickerRef.current = node;
    if (!node) setPickerOpen(false);
  }, []);
  const openPicker = useCallback(() => {
    pickerRef.current?.showModal();
    setPickerOpen(true);
  }, []);
  /** Starts a workout from its first block; the ride, its clock and its recording carry on. */
  const startWorkout = useCallback((picked: PickedWorkout) => {
    const current = recordingRef.current;
    const now = Date.now();
    // Finish the outgoing segment on the plan it followed, then follow the revision just loaded (it may have been edited).
    const outgoing = planFor(current);
    addWorkout(picked);
    commit(startWorkoutSegment(current, outgoing, { sessionId: picked.sessionId, title: picked.title, plan: picked.plan }, now, manager.getReading(now)), true);
    setStartedNote(`Riding “${picked.title}”. Ride at least half to count it as a completed workout.`);
  }, [addWorkout, commit, manager, planFor]);
  useEffect(() => {
    if (!startedNote) return;
    const timer = window.setTimeout(() => setStartedNote(null), 12_000);
    return () => window.clearTimeout(timer);
  }, [startedNote]);
  /** Leaves the workout and keeps riding free, with ERG released. */
  const endWorkout = useCallback(() => {
    setStartedNote(null);
    const current = recordingRef.current;
    const now = Date.now();
    commit(endWorkoutSegment(current, planFor(current), now, manager.getReading(now)), true);
  }, [commit, manager, planFor]);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  }, []);

  const save = useCallback(async (): Promise<void> => {
    const current = recordingRef.current;
    if (pendingSaveRef.current || savedRef.current || current.status !== 'finished' || current.timerSec === 0) return;
    const operation = new AbortController();
    pendingSaveRef.current = operation;
    const { signal } = operation;
    setSaveState({ kind: 'saving', attempt: 1 });

    try {
      await checkpointWriter.flush();
      const body = JSON.stringify(toImportPayload(current));
      for (let attempt = 1; !signal.aborted; attempt += 1) {
        setSaveState({ kind: 'saving', attempt });
        let response: Response | null = null;
        try {
          response = await fetch('/api/activity-imports', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            signal,
          });
        } catch {
          // A lost response can be retried with the same import fingerprint.
        }
        const payload = response ? await response.json().catch(() => null) : null;
        if (signal.aborted) return;
        // The server returns the primary workout or the Free ride entry it created. A duplicate returns the existing entry.
        const savedSessionId = Number.isSafeInteger(payload?.sessionId) && payload.sessionId > 0 ? payload.sessionId as number : null;
        if (response?.ok && savedSessionId !== null) {
          savedRef.current = true;
          setCheckpointFailed(false);
          const cleared = await checkpointWriter.acknowledge(current, savedSessionId, checkpointAccess !== 'ready');
          setSaveState({
            kind: 'saved',
            sessionId: savedSessionId,
            note: !cleared ? 'A device copy may still appear under unsaved rides.' : payload.duplicate === true ? 'This ride was already saved.' : null,
            activityId: Number.isSafeInteger(payload.activityId) ? payload.activityId : null,
            title: typeof payload.title === 'string' && payload.title ? payload.title : null,
          });
          return;
        }
        const retryable = !response || response.status >= 500 || response.status === 429;
        if (!retryable || attempt >= SAVE_RETRY_LIMIT) {
          const error = response?.ok ? 'TempoBuilder could not confirm that this ride was saved.'
            : typeof payload?.error === 'string' ? payload.error
              : response ? 'TempoBuilder could not save this ride.' : 'Could not reach TempoBuilder.';
          setSaveState({ kind: 'failed', error });
          return;
        }
        await new Promise<void>((resolve) => {
          const done = () => {
            window.clearTimeout(timer);
            signal.removeEventListener('abort', done);
            resolve();
          };
          const timer = window.setTimeout(done, 1000 * 2 ** attempt);
          signal.addEventListener('abort', done, { once: true });
        });
      }
    } catch {
      setSaveState({ kind: 'failed', error: 'TempoBuilder could not get this ride ready to save.' });
    } finally {
      pendingSaveRef.current = null;
    }
  }, [checkpointAccess, checkpointWriter]);

  const finish = useCallback(() => {
    const current = recordingRef.current;
    if (current.status !== 'running' && current.status !== 'paused') return;
    const now = Date.now();
    const finished = finishRecording(current, planFor(current), now, manager.getReading(now));
    commit(finished, true);
    if (finished.timerSec > 0) void save();
  }, [commit, manager, planFor, save]);

  const discard = async () => {
    if (pendingSaveRef.current || savedRef.current) return 'This ride is being saved or has already been saved.';
    discarding.current = true;
    try {
      if (!await checkpointWriter.clear(initialSessionId)) return RIDE_CLEANUP_FAILED;
      setRecovered(null);
      setSaveState({ kind: 'idle' });
      setCheckpointFailed(false);
      commit(newRecording());
      return null;
    } finally {
      discarding.current = false;
    }
  };

  // Keyboard: space pause/resume, N next step, B previous step, E trainer mode, +/- target, F fullscreen.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (discardOpen || connectionsRef.current?.open || switchDialogRef.current?.open || finishDialogRef.current?.open || phoneSheetRef.current?.open || pickerRef.current?.open || event.metaKey || event.ctrlKey || event.altKey || target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // A focused control keeps its native Space activation; letter shortcuts still work after a click.
      if (event.key === ' ' && target?.closest('button, a, summary')) return;
      if ((event.key === 'f' || event.key === 'F') && document.fullscreenEnabled) { toggleFullscreen(); return; }
      if (!active) return;
      if (event.key === ' ') { event.preventDefault(); togglePause(); }
      else if (event.key === 'n' || event.key === 'N') skip();
      else if (event.key === 'b' || event.key === 'B') goBack();
      else if (event.key === 'e' || event.key === 'E') toggleErgOrMode();
      else if (event.key === 'v' || event.key === 'V') toggleEntertainment();
      else if (event.key === '+' || event.key === '=') adjustTrainer(1);
      else if (event.key === '-' || event.key === '_') adjustTrainer(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, adjustTrainer, discardOpen, goBack, skip, toggleEntertainment, toggleErgOrMode, toggleFullscreen, togglePause]);

  const { samples, laps: recordedLaps, timerSec, stepIndex, stepElapsedSec } = recording;
  const lap = useMemo(() => currentLapStats({ samples, laps: recordedLaps }), [samples, recordedLaps]);
  const workout = useMemo(() => summarizeRecording(recording, ftpWatts), [recording, ftpWatts]);
  const timeline = freeRiding || status === 'finished';
  const segmentStartSec = segment.startSec;
  const segmentLaps = useMemo(() => recordedLaps.filter((entry) => entry.startSec >= segmentStartSec), [recordedLaps, segmentStartSec]);
  const positionSec = timeline ? timerSec : planPositionSec({ stepIndex, stepElapsedSec, timerSec, laps: segmentLaps }, plan);
  const domainSec = !timeline ? Math.max(plan.totalSec, positionSec)
    : status === 'finished' ? Math.max(1, timerSec) : Math.max(600, Math.ceil((timerSec + 300) / 300) * 300);
  const timelinePlan = useMemo(
    () => timeline ? rideTimelinePlan({ laps: recordedLaps, samples, timerSec }, ftpWatts) : null,
    [timeline, recordedLaps, samples, timerSec, ftpWatts],
  );
  const chartPlan = timelinePlan ?? plan;
  const buckets = useMemo(
    () => timeline ? rideTimelineBuckets({ samples }, domainSec) : powerBuckets({ samples, laps: segmentLaps, timerSec }, plan, domainSec),
    [timeline, samples, segmentLaps, timerSec, plan, domainSec],
  );
  const totalLabel = freeRiding || recording.segments.length > 1 ? 'Ride' : 'Workout';
  const showStrip = recording.segments.length > 1;

  const lostDevices = RIDE_DEVICE_ROLES.filter((role) => devices[role].status === 'reconnecting');
  const stepLabel = (index: number) => plan.steps[index]?.controlMode === 'free' ? 'Free ride' : steps[index]?.label ?? (index >= plan.steps.length ? 'Free ride' : `Block ${index + 1}`);

  const backLink = <BackLink target={back} variant="compact" />;
  const fullscreenButton = fullscreenSupported ? (
    <button type="button" className={`${iconControlClassName} max-md:size-11`} onClick={toggleFullscreen} aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} title={`${fullscreen ? 'Exit full screen' : 'Full screen'} (F)`} aria-pressed={fullscreen}>
      {fullscreen ? <Minimize aria-hidden="true" size={18} strokeWidth={1.6} /> : <Maximize aria-hidden="true" size={18} strokeWidth={1.6} />}
    </button>
  ) : null;
  const deviceControls = { devices, manager, blocker: bluetoothBlocker, notice: connectionsNotice };

  const connectionsDialog = (
    <dialog
      ref={attachConnections}
      onClose={() => setConnectionsOpen(false)}
      aria-labelledby="ride-connections-title"
      className="tempobuilder-alert-dialog w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-[var(--shadow-overlay)]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="ride-connections-title" className="text-base font-medium">Devices</h2>
        <button ref={connectionsCloseRef} type="button" className={secondaryButtonClassName} autoFocus onClick={() => connectionsRef.current?.close()}>Close</button>
      </div>
      <RideDeviceControls {...deviceControls} />
    </dialog>
  );

  const leavingVideo = entertainment === 'youtube' && !isPhone;
  const switchDialog = (
    <dialog
      ref={attachSwitchDialog}
      onClose={() => setPendingSwitch(null)}
      aria-labelledby="ride-switch-title"
      aria-describedby="ride-switch-text"
      className="tempobuilder-alert-dialog w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-[var(--shadow-overlay)]"
    >
      <h2 id="ride-switch-title" className="text-base font-medium">{leavingVideo ? 'Leave the video?' : 'Leave the course?'}</h2>
      <p id="ride-switch-text" className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        {switchConsequence(leavingVideo)} Your ride keeps recording.
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className={secondaryButtonClassName} onClick={() => switchDialogRef.current?.close()}>{leavingVideo ? 'Keep watching' : 'Keep riding it'}</button>
        <button type="button" className={primaryButtonClassName} onClick={confirmSwitch}>{pendingSwitch ? switchLabel(pendingSwitch) : 'Leave'}</button>
      </div>
    </dialog>
  );

  const finishText = recording.segments.some((entry) => entry.kind === 'workout')
    ? 'Saving adds this ride to My activities as one activity. A workout is marked as done when you ride at least half of its timed duration. Discarding deletes this ride.'
    : 'Saving adds this free ride to My activities as one activity. Discarding deletes it.';
  const finishDialog = (
    <dialog
      ref={attachFinishDialog}
      onClose={() => setFinishOpen(false)}
      aria-labelledby="ride-finish-title"
      aria-describedby="ride-finish-text"
      className="tempobuilder-alert-dialog w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-[var(--shadow-overlay)]"
    >
      <h2 id="ride-finish-title" className="text-base font-medium">Finish this ride?</h2>
      <p id="ride-finish-text" className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        {finishText}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className={`${secondaryButtonClassName} sm:mr-auto`} onClick={() => finishDialogRef.current?.close()}>Keep riding</button>
        <button type="button" className={secondaryButtonClassName} onClick={() => { finishDialogRef.current?.close(); setDiscardOpen(true); }}>Discard…</button>
        <button type="button" className={primaryButtonClassName} onClick={() => { finishDialogRef.current?.close(); finish(); }}>Finish and save</button>
      </div>
    </dialog>
  );

  const shortcutLegend = (
    <dl aria-label="Keyboard shortcuts" className="hidden flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[var(--text-muted)] md:flex [@media(pointer:coarse)]:hidden">
      <div className="flex items-center gap-1.5"><dt><Kbd>Space</Kbd></dt><dd>Pause</dd></div>
      <div className="flex items-center gap-1.5"><dt className="flex gap-1"><Kbd>B</Kbd><Kbd>N</Kbd></dt><dd>Previous / next block</dd></div>
      <div className="flex items-center gap-1.5"><dt><Kbd>E</Kbd></dt><dd>ERG / incline</dd></div>
      <div className="flex items-center gap-1.5"><dt className="flex gap-1"><Kbd>+</Kbd><Kbd>−</Kbd></dt><dd>{freeRiding ? 'Watts / incline' : 'Intensity / incline'}</dd></div>
      {status === 'ready' ? null : <div className="flex items-center gap-1.5"><dt><Kbd>V</Kbd></dt><dd>Entertainment</dd></div>}
      {fullscreenSupported ? <div className="flex items-center gap-1.5"><dt><Kbd>F</Kbd></dt><dd>Full screen</dd></div> : null}
    </dl>
  );

  const pickerDialog = (
    <RideWorkoutPicker ref={attachPicker} open={pickerOpen} switching={!freeRiding} onClose={() => setPickerOpen(false)} onPick={startWorkout} />
  );

  const discardDialog = discardOpen ? (
    <DiscardRideDialog title={recovered?.recording.sessionTitle ?? recording.sessionTitle} onClose={() => setDiscardOpen(false)} onDiscard={discard} />
  ) : null;
  const checkpointWarning = checkpointFailed ? (
    <p role="alert" className="border-b border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] px-4 py-2 text-sm text-[var(--text)]">
      TempoBuilder couldn’t keep the latest ride data on this device. Keep this tab open and save or download your ride at the end.
    </p>
  ) : null;

  const inWorkspace = initialSessionId === null;
  const readyForFreeRide = inWorkspace && status === 'ready' && !recovered;
  const rideHeight = inWorkspace ? 'ride-workspace-frame--fill' : 'h-dvh';
  const minRideHeight = inWorkspace ? 'ride-workspace-frame' : 'min-h-dvh';
  const frame = (stateLabel: string, controls: ReactNode, body: ReactNode, label: string, fill = false) => (
    <div className={`flex flex-col ${inWorkspace ? 'workspace-container' : ''} ${!inWorkspace || active ? 'ride-mode' : ''} ${fill ? `${rideHeight} ${minRideHeight} overflow-hidden` : minRideHeight}`}>
      <header className={`flex flex-wrap items-center gap-x-4 gap-y-2 ${inWorkspace ? 'py-5' : 'min-h-16 border-b border-[var(--border)] px-3 py-2 sm:px-5'}`}>
        <div className="flex min-w-0 flex-1 basis-40 items-center gap-2">
          {backLink}
          <div className="min-w-0">
            <h1 className={inWorkspace ? pageHeadingClassName : 'truncate text-[15px] font-medium text-[var(--text)]'}>{frameTitle}</h1>
            {!readyForFreeRide ? <p className="truncate text-[12px] text-[var(--text-muted)]">{stateLabel}</p> : null}
          </div>
        </div>
        {(active || (recovered && status === 'ready')) ? <RideDeviceStatusButton devices={devices} onOpen={openConnections} /> : null}
        {controls ? (
          <div className="flex flex-wrap items-center gap-2 max-xl:basis-full sm:gap-3">
            {controls}
            {fullscreenButton}
          </div>
        ) : fullscreenButton}
      </header>
      {checkpointWarning}
      <main id="ride" aria-label={label} className="flex min-h-0 flex-1 flex-col">{body}</main>
      {(active || (recovered && status === 'ready')) ? connectionsDialog : null}
      {active ? switchDialog : null}
      {active ? finishDialog : null}
      {active ? pickerDialog : null}
      {discardDialog}
    </div>
  );

  const canChangeRecording = checkpointAccess === 'ready';
  const storageNotice = checkpointAccess === 'read-only' ? RIDE_LOCK_UNAVAILABLE : RIDE_STORAGE_UNAVAILABLE;

  if (!canChangeRecording && !recovered && status === 'ready') {
    const checking = checkpointAccess === 'checking';
    const accessText = checkpointAccess === 'busy' ? RIDE_IN_USE
      : checkpointAccess === 'read-only' ? RIDE_LOCK_UNAVAILABLE
      : 'Could not check this device for an unfinished ride.';
    return frame('Ride', null, (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-5 py-10">
        <p role={checking ? 'status' : 'alert'}>{checking ? 'Checking this device for an unfinished ride…' : accessText}</p>
        {!checking ? <button type="button" className={secondaryButtonClassName} onClick={() => { setCheckpointAccess('checking'); setAccessAttempt((count) => count + 1); }}>Try again</button> : null}
      </div>
    ), 'Check for an unfinished ride');
  }

  if (recovered?.savedSessionId !== undefined && status === 'ready') {
    const savedSessionId = recovered.savedSessionId;
    const cleanup = async () => {
      if (cleaningSavedCopy) return;
      setCleaningSavedCopy(true);
      setSavedCleanupError(undefined);
      try {
        const { rides: [current], complete } = await readStoredRides(userId, initialSessionId);
        if (!complete || current?.savedSessionId !== savedSessionId || current.recording.startedAtMs !== recovered.recording.startedAtMs) {
          setSavedCleanupError('Could not verify the saved device copy. Reload this page and try again.');
          return;
        }
        if (await checkpointWriter.clear(initialSessionId)) setRecovered(null);
        else setSavedCleanupError(RIDE_CLEANUP_FAILED);
      } finally {
        setCleaningSavedCopy(false);
      }
    };
    return frame('Ride saved', null, (
      <div className="mx-auto w-full max-w-2xl space-y-4 px-5 py-10">
        <h2 className="text-xl font-medium">This ride was already saved</h2>
        {!canChangeRecording ? <p>Device copies can be removed when storage and tab coordination are available.</p> : null}
        {savedCleanupError ? <p role="alert" className="text-[var(--status-danger)]">{savedCleanupError}</p> : null}
        <div className="flex flex-wrap gap-3">
          <Link href="/athlete" className={primaryButtonClassName}>Back to Ride</Link>
          <Link href={sessionHrefFor(savedSessionId)} className={secondaryButtonClassName}>Open activity</Link>
          {canChangeRecording ? <button type="button" className={secondaryButtonClassName} disabled={cleaningSavedCopy} onClick={() => void cleanup()}>{cleaningSavedCopy ? 'Removing…' : 'Remove device copy'}</button> : null}
          <button type="button" className={secondaryButtonClassName} onClick={() => downloadRideBackup(recovered.recording)}>Download backup</button>
        </div>
      </div>
    ), 'Saved ride');
  }

  if (recovered && status === 'ready') {
    const recoveredSummary = summarizeRecording(recovered.recording, ftpWatts);
    const canResume = canChangeRecording && recovered.compatible && recovered.recording.status !== 'finished';
    return frame('Unfinished ride', null, (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-5 py-10">
        <div>
          <h2 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text)]">Unfinished ride found</h2>
          <p className="mt-2 text-[14px] text-[var(--text-secondary)]">Last checkpoint {new Date(recovered.savedAtMs).toLocaleString()} · Only on this device</p>
          {!canChangeRecording ? <p role="alert" className="mt-2 text-[14px] text-[var(--status-warning)]">{storageNotice}</p> : null}
          {canChangeRecording && !recovered.compatible ? <p className="mt-2 text-[14px] text-[var(--status-warning)]">The workout could not be restored. You can still save this recording.</p> : null}
        </div>
        <div className="grid grid-cols-3 gap-6 border-y border-[var(--border)] py-6">
          <Stat label="Recorded" value={formatClock(recoveredSummary.timerSec)} />
          <Stat label="Avg power" value={display(recoveredSummary.averagePowerWatts)} unit="W" />
          <Stat label="Avg HR" value={display(recoveredSummary.averageHeartRateBpm)} unit="bpm" />
        </div>
        <div className="flex flex-wrap gap-3">
          {canResume ? <button type="button" className={primaryButtonClassName} onClick={() => { commit(restoreRecording(recovered.recording), true); setRecovered(null); }}>Restore paused ride</button> : null}
          {checkpointAccess !== 'read-only' ? <button
            type="button"
            className={canResume ? secondaryButtonClassName : primaryButtonClassName}
            onClick={() => {
              commit(finishRideCheckpoint(recovered.recording, recovered.savedAtMs), true);
              setRecovered(null);
              void save();
            }}
          >
            Save what I have
          </button> : null}
          <button type="button" className={secondaryButtonClassName} onClick={() => downloadRideBackup(recovered.recording)}>Download backup</button>
          {canChangeRecording ? <button type="button" className={`${secondaryButtonClassName} sm:ml-auto`} onClick={() => setDiscardOpen(true)}>Discard…</button> : null}
        </div>
      </div>
    ), 'Unfinished ride');
  }

  if (status === 'finished') {
    const summary = workout;
    const execution = recordedRideExecution(recording);
    const structure = summarizeRideStructure(execution);
    const blocksByStart = new Map(execution?.segments.flatMap((part) => part.blocks.map((block) => [block.startSec, block] as const)));
    const lapRows = summarizeLaps(recording).flatMap((entry) => {
      if (entry.durationSec <= 0) return [];
      const block = blocksByStart.get(entry.startSec);
      const lapSegment = segmentOfLap(recording, entry);
      const label = lapSegment?.kind !== 'workout' ? FREE_RIDE_TITLE
        : block?.step ? riddenBlockLabel(block) : `Block ${entry.stepIndex + 1}`;
      return [{ ...entry, label, step: block?.step ?? undefined, workoutTitle: lapSegment?.kind === 'workout' && recording.segments.length > 1 ? lapSegment.title : null }];
    });
    const saveButton = saveState.kind === 'saved' ? (
      <>
        <Link href="/athlete" className={primaryButtonClassName}>Back to Ride</Link>
        <Link href={sessionHrefFor(saveState.sessionId)} className={secondaryButtonClassName}>Open saved ride</Link>
        {saveState.activityId !== null ? (
          <StravaPostAction activityId={saveState.activityId} returnPath={`/athlete/session/${saveState.sessionId}?from=home&post=strava`} triggerLabel="Upload to Strava" />
        ) : null}
      </>
    ) : (
      <button type="button" className={primaryButtonClassName} disabled={saveState.kind === 'saving'} onClick={() => void save()}>
        {saveState.kind === 'saving' ? (saveState.attempt > 1 ? `Retrying (${saveState.attempt})…` : 'Saving…') : saveState.kind === 'failed' ? 'Try again' : 'Save to TempoBuilder'}
      </button>
    );
    return frame('Ride complete', null, (
      <div className="mx-auto w-full max-w-[1400px] space-y-10 px-4 py-8 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="text-[clamp(1.75rem,1.4rem+1.2vw,2.5rem)] font-medium tracking-[-0.02em] text-[var(--text)]">Ride complete</h2>
            <div className="mt-2 min-h-5 text-[14px]">
              {saveState.kind === 'saved' ? <p role="status" className="text-[var(--status-success)]">{saveState.title ? `Saved as “${saveState.title}” in My activities.` : 'Saved and added to My activities.'}{saveState.note ? ` ${saveState.note}` : ''}</p> : null}
              {saveState.kind === 'saved' && saveState.activityId !== null ? <p className="mt-1 text-[var(--text-secondary)]">Upload it to Strava now or later from Activities.</p> : null}
              {saveState.kind === 'failed' ? <p role="alert" className="text-[var(--status-danger)]">{saveState.error}</p> : null}
              {saveState.kind === 'saving' ? <p role="status" className="text-[var(--text-secondary)]">Saving to TempoBuilder…</p> : null}
              {timerSec >= MAX_ACTIVITY_IMPORT_DURATION_SEC ? <p className="text-[var(--text-secondary)]">This ride reached the 36-hour recording limit.</p> : null}
            {saveState.kind === 'idle' ? <p className="text-[var(--text-secondary)]">Your ride stays on this device until it’s saved to TempoBuilder.</p> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {saveButton}
            <button type="button" className={secondaryButtonClassName} onClick={() => downloadRideBackup(recording)}>Download backup</button>
            {canChangeRecording && saveState.kind !== 'saved' ? <button type="button" className={secondaryButtonClassName} disabled={saveState.kind === 'saving'} onClick={() => setDiscardOpen(true)}>Discard…</button> : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-8 gap-y-6 border-y border-[var(--border)] py-6 sm:grid-cols-4 xl:grid-cols-6">
          <Stat label="Ride time" value={formatClock(summary.timerSec)} />
          <Stat label="Avg power" value={display(summary.averagePowerWatts)} unit="W" />
          <Stat label="Normalized" value={display(summary.normalizedPowerWatts)} unit="W" />
          <Stat label="Work" value={display(summary.workKj)} unit="kJ" />
          <Stat label="TSS" value={display(summary.tss)} />
          <Stat label="IF" value={display(summary.intensityFactor, 2)} />
          <Stat label="Avg HR" value={display(summary.averageHeartRateBpm)} unit="bpm" />
          <Stat label="Max HR" value={display(summary.maxHeartRateBpm)} unit="bpm" />
          <Stat label="Max power" value={display(summary.maxPowerWatts)} unit="W" />
          <Stat label="Avg cadence" value={display(summary.averageCadenceRpm)} unit="rpm" />
          <Stat label="Distance" value={summary.distanceMeters > 0 ? formatDistance(summary.distanceMeters) : '--'} />
          {summary.elevationGainMeters !== null ? <Stat label="Elevation" value={String(summary.elevationGainMeters)} unit="m" /> : null}
          {summary.distanceModel && summary.distanceMeters > 0 && summary.timerSec > 0 ? <Stat label="Avg speed" value={((summary.distanceMeters / summary.timerSec) * 3.6).toFixed(1)} unit="km/h" /> : null}
          <Stat label="Elapsed" value={formatClock(summary.elapsedSec)} />
        </div>
        {summary.distanceModel && summary.distanceMeters > 0 ? (
          <p className="-mt-3 flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--brand)]" />
            {describeRideDistance(summary.distanceModel)}
          </p>
        ) : null}

        <section aria-label="Recorded ride profile" className="space-y-3">
          {recording.segments.length > 1 ? <RideSegmentStrip recording={recording} /> : null}
          <WorkoutProfileChart plan={chartPlan} positionSec={null} buckets={buckets} domainSec={domainSec} heartRateMaxBpm={heartRateMaxBpm} className="h-52 sm:h-64" />
        </section>

        <section aria-labelledby="ride-blocks" className="pt-4">
          <h3 id="ride-blocks" className="text-[16px] font-medium text-[var(--text)]">Blocks ridden</h3>
          {structure ? (
            <div className="mt-2">
              <RiddenWorkoutFacts
                workouts={structure.workouts}
                freeRideSec={structure.freeRideSec}
                pending={saveState.kind !== 'saved'}
              />
            </div>
          ) : null}
          {lapRows.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="data w-full min-w-[640px] text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    <th scope="col" className="py-2 pr-4 font-medium">Block</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Time</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Target</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Avg power</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">vs target</th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">Max power</th>
                    <th scope="col" className="py-2 text-right font-medium">Avg HR</th>
                  </tr>
                </thead>
                <tbody>
                  {lapRows.map((entry, index) => {
                    const { step } = entry;
                    const tone = complianceTone(entry.averagePowerWatts, entry.averageTargetWatts);
                    const delta = entry.averagePowerWatts !== null && entry.averageTargetWatts !== null ? entry.averagePowerWatts - entry.averageTargetWatts : null;
                    return (
                      <tr key={`${entry.stepIndex}-${index}`} className="border-b border-[var(--border)] text-[var(--text)]">
                        <td className="py-2.5 pr-4">
                          <span className="inline-flex items-center gap-2.5">
                            <span aria-hidden="true" className="h-4 w-1 rounded-full" style={{ background: stepSwatchColor(step, ftpWatts) }} />
                            <span className="font-sans">{entry.label}{entry.workoutTitle ? <span className="text-[var(--text-muted)]"> – {entry.workoutTitle}</span> : null}</span>
                          </span>
                        </td>
                        <td className="py-2.5 pr-4 text-right">{formatClock(entry.durationSec)}</td>
                        <td className="py-2.5 pr-4 text-right text-[var(--text-secondary)]">{entry.averageTargetWatts !== null ? `${entry.averageTargetWatts}\u00A0W` : '--'}</td>
                        <td className="py-2.5 pr-4 text-right">{entry.averagePowerWatts !== null ? `${entry.averagePowerWatts}\u00A0W` : '--'}</td>
                        <td className="py-2.5 pr-4 text-right" style={{ color: tone === 'none' ? 'var(--text-muted)' : TONE_VAR[tone] }}>
                          {delta === null ? '--' : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${Math.abs(delta)}\u00A0W`}
                        </td>
                        <td className="py-2.5 pr-4 text-right text-[var(--text-secondary)]">{entry.maxPowerWatts !== null ? `${entry.maxPowerWatts}\u00A0W` : '--'}</td>
                        <td className="py-2.5 text-right">{entry.averageHeartRateBpm !== null ? `${entry.averageHeartRateBpm}` : '--'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-2 text-[14px] text-[var(--text-secondary)]">No blocks were recorded.</p>}
        </section>
      </div>
    ), 'Ride summary');
  }

  if (status === 'ready' && freeRiding) {
    return frame('Ready to ride', null, (
      <div className="flex w-full flex-col gap-6 pb-8">
        <div className="grid items-start gap-5 md:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)] lg:gap-10">
          <RideDeviceSetup {...deviceControls} onStart={start} startLabel="Start free ride" />
          <div>
            <p className="max-w-2xl text-[14px] text-[var(--text-secondary)]">Ride as long as you like. Start a workout from the ride screen at any time, and go back to free riding when it ends. Everything is saved as one activity.</p>
            <fieldset className="mt-6">
              <legend className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">Trainer</legend>
              {/* The remembered setting is read on the client only. */}
              {hydrated ? (
                <div className="flex flex-wrap items-center gap-2">
                  {freeModeControl('setup')}
                  {freeAdjustment ? (
                    <div className="flex items-center gap-2">
                      <span aria-hidden="true" className="hidden h-6 w-px bg-[var(--border)] sm:block" />
                      <TrainerStepper adjustment={freeAdjustment} onAdjust={adjustTrainer} setup />
                    </div>
                  ) : null}
                </div>
              ) : <div className="h-11" />}
              <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
                {freeTrainerMode === 'erg' ? 'The trainer holds this power whatever your cadence. Change it with + and − while you ride.'
                  : freeTrainerMode === 'incline' ? 'The trainer rides like a road at this incline: 0 % is flat. Shift gears to change your effort. Change it any time while riding.'
                    : 'The trainer rides like a flat road: you set the effort with your gears and cadence.'}
              </p>
            </fieldset>
            <div className="mt-6">
              <RideSetupPicker
                courseId={hydrated ? courseChoice : DEFAULT_COURSE_ID}
                onCourse={chooseCourse}
                screen={!hydrated ? 'off' : isPhone && entertainment === 'youtube' ? 'course' : entertainment}
                onScreen={setEntertainment}
                allowVideo={!isPhone}
              />
            </div>
            <p className="mt-4 text-[13px] text-[var(--text-secondary)]">Saving adds the ride to My activities. A workout is marked as done when you ride at least half of its timed duration.</p>
          </div>
        </div>
        <UnsavedRidesNotice userId={userId} excludeSessionId={null} />
        {shortcutLegend}
      </div>
    ), 'Ride setup');
  }

  if (status === 'ready') {
    const blockCount = plan.steps.filter((step) => step.kind !== 'pause' && step.durationSec > 0).length;
    const plannedTss = activeWorkout?.plannedTss ?? 0;
    return frame('Ready to ride', null, (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
        <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-10">
          <RideDeviceSetup {...deviceControls} onStart={start} />
          <div>
            <h2 className="text-[clamp(1.75rem,1.3rem+1.6vw,3rem)] font-medium leading-tight tracking-[-0.025em] text-[var(--text)]">{sessionTitle}</h2>
            <div className="mt-4 grid max-w-2xl grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Duration" value={formatClock(plan.totalSec)} />
              <Stat label="Blocks" value={String(blockCount)} />
              <Stat label="FTP" value={display(plan.ftpWatts)} unit={plan.ftpWatts ? 'W' : undefined} />
              <Stat label="TSS" value={display(plannedTss)} />
            </div>
            <div className="mt-6">
              <RideSetupPicker
                courseId={hydrated ? courseChoice : DEFAULT_COURSE_ID}
                onCourse={chooseCourse}
                screen={!hydrated ? 'off' : isPhone && entertainment === 'youtube' ? 'course' : entertainment}
                onScreen={setEntertainment}
                allowVideo={!isPhone}
              />
            </div>
            <p className="mt-4 text-[13px] text-[var(--text-secondary)]">
              Ride at least half of this workout to mark it as done when you save.
            </p>
          </div>
        </div>
        <UnsavedRidesNotice userId={userId} excludeSessionId={initialSessionId} />
        <section aria-label="Workout profile" className="flex flex-col pb-4">
          <WorkoutProfileChart plan={chartPlan} positionSec={null} buckets={[]} domainSec={plan.totalSec} heartRateMaxBpm={heartRateMaxBpm} className="h-[clamp(180px,35dvh,360px)]" />
        </section>
        {steps.some((step) => step.missingReference === 'ftp') ? (
          <p className="text-[14px] text-[var(--status-warning)]">
            <Link href={PROFILE_FTP_HREF} className="underline underline-offset-2 hover:text-[var(--text)]">Add FTP in Profile</Link> to turn %FTP targets into watts. Until then {planHasPowerTargets(plan) ? 'those blocks stay' : 'the trainer stays'} in free ride.
          </p>
        ) : !planHasPowerTargets(plan) ? (
          <p className="text-[14px] text-[var(--status-warning)]">This workout has no power targets, so the trainer stays in free ride.</p>
        ) : null}
        {shortcutLegend}
      </div>
    ), 'Ride setup');
  }

  const threeSecond = threeSecondPower(recording, live);
  const tone = complianceTone(threeSecond, targetWatts);
  const toneColor = TONE_VAR[tone];
  const delta = threeSecond !== null && targetWatts !== null ? threeSecond - targetWatts : null;
  const toneText = tone === 'on' ? 'On target' : tone === 'over' ? 'Above target' : 'Below target';
  // Watts when the trainer has a power target; otherwise the target resolved from the profile, else as written.
  const stepTarget = (watts: number | null, step: ExecutionStep | undefined) => watts !== null
    ? { value: String(watts), unit: 'W' }
    : step?.resolvedTarget ?? (step?.prescribedTarget ? { value: step.prescribedTarget, unit: null } : null);
  const shownTarget = currentStep && currentStep.controlMode !== 'free' ? stepTarget(targetWatts, steps[stepIndex]) : null;
  const cadenceChip = cadenceTargetChip(currentStep);
  const cadenceHint = cadenceTargetHint(currentStep);
  // A calm cue block: the cue in full ink, the cadence target as a quiet chip beside it.
  const coaching = currentStep?.cue || cadenceChip ? (
    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {currentStep?.cue ? <p className="break-words text-[15px] leading-snug text-[var(--text)] sm:text-base">{currentStep.cue}</p> : null}
      {cadenceChip ? <span className="data rounded-full border border-[var(--border-strong)] px-2.5 py-0.5 text-[12px] leading-5 text-[var(--text-secondary)]">{cadenceChip}</span> : null}
    </div>
  ) : null;
  const cadenceTarget = cadenceHint ? <span className="text-[12px] text-[var(--text-muted)]">{cadenceHint}</span> : null;
  // Only a %FTP target without FTP asks for FTP; other targets ride by their own numbers.
  const needsFtp = currentStep !== undefined && steps[stepIndex]?.missingReference === 'ftp';
  // Free riding straight after a workout ridden to its last block.
  const previousSegment = recording.segments.at(-2);
  const finishedWorkout = freeRiding && previousSegment?.kind === 'workout' ? workouts.get(previousSegment.sessionId) : undefined;
  const lastLapBefore = recordedLaps.filter((entry) => entry.startSec < segmentStartSec).at(-1);
  const lastStepIndex = finishedWorkout ? finishedWorkout.plan.steps.findLastIndex((step) => step.durationSec > 0) : -1;
  const workoutFinished = finishedWorkout !== undefined && lastLapBefore?.stepIndex === lastStepIndex;
  const ergOn = recording.ergEnabled && devices.ergAvailable;
  const stepTime = currentStep
    ? currentStep.durationSec - stepElapsedSec
    : timerSec - (recordedLaps.at(-1)?.startSec ?? 0);
  const stepProgress = currentStep && currentStep.durationSec > 0 ? stepElapsedSec / currentStep.durationSec : 0;
  const nextStep = plan.steps[stepIndex + 1];
  const nextTarget = targetWattsAt(nextStep, 0, recording.biasPct);
  const nextRamp = nextStep && nextStep.controlMode !== 'free' ? stepWattsText(nextStep, recording.biasPct) : null;
  const nextShownTarget = nextStep && nextStep.controlMode !== 'free'
    ? nextRamp?.includes('→') ? { value: nextRamp, unit: 'W' } : stepTarget(nextTarget, steps[stepIndex + 1]) : null;
  const nextTargetText = nextShownTarget ? ` – ${nextShownTarget.value}${nextShownTarget.unit ? `\u00A0${nextShownTarget.unit}` : ''}` : null;
  const nextCue = nextStep?.cue ? <p className="mt-2 break-words text-[13px] leading-snug text-[var(--text-secondary)]">Next cue: {nextStep.cue}</p> : null;
  const remainingSec = Math.max(0, plan.totalSec - positionSec);
  const deviation = delta !== null && targetWatts ? Math.max(-1, Math.min(1, delta / Math.max(20, targetWatts * 0.25))) : null;
  const intervalColor = currentStep ? stepSwatchColor(currentStep, plan.ftpWatts) : 'var(--brand)';
  const hasPowerTargets = planHasPowerTargets(plan);
  const ftpPercent = threeSecond !== null && plan.ftpWatts ? Math.round((threeSecond / plan.ftpWatts) * 100) : null;
  const biasText = `${recording.biasPct > 0 ? '+' : recording.biasPct < 0 ? '−' : ''}${Math.abs(recording.biasPct)}%`;
  const unit = (value: number | null | undefined, text: string) => value === null || value === undefined ? undefined : text;

  // In the free ride straight after a workout, Previous goes back into that workout's last block.
  const canGoBack = freeRiding
    ? previousSegment?.kind === 'workout' && (workouts.get(previousSegment.sessionId)?.plan.steps.some((step) => step.durationSec > 0) ?? false)
    : plan.steps.slice(0, Math.min(stepIndex, plan.steps.length)).some((step) => step.durationSec > 0);
  const freeRideDetail = freeTrainerMode === 'erg' ? `ERG at ${powerLabel}`
    : freeTrainerMode === 'incline' ? `Incline ${gradeLabel}` : 'No ERG';
  const freeRideHint = freeTrainerMode === 'erg' ? `The trainer holds ${powerLabel} whatever your gear or cadence.`
    : freeTrainerMode === 'incline' ? freeGradePct === 0 ? 'Flat road: shift gears to change your effort.'
      : `Like a ${Math.abs(freeGradePct)}% ${freeGradePct > 0 ? 'climb' : 'descent'}: shift gears to change your effort.`
      : 'Flat road: you set the effort with your gears and cadence.';
  const workoutAdjustment = ergEnabled && hasPowerTargets ? { label: 'Intensity', step: '1%', value: biasText }
    : !ergEnabled && freeTrainerMode === 'incline' ? slopeAdjustment : null;
  const workoutStepper = workoutAdjustment ? (
    <TrainerStepper adjustment={workoutAdjustment} onAdjust={adjustTrainer} />
  ) : null;
  const freeStepper = freeAdjustment ? (
    <TrainerStepper adjustment={freeAdjustment} onAdjust={adjustTrainer} compact={isPhone} />
  ) : null;
  // Mode and values stay changeable without a trainer, so this says why nothing happens yet.
  const noTrainerNote = freeRiding && freeTrainerMode !== 'free' && !devices.ergAvailable ? NO_TRAINER_NOTE : null;
  const rideParts = recording.segments.length > 1 ? `${recording.segments.length} parts` : undefined;
  const ergButton = (
    <button
      type="button"
      className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${buttonFocusClassName} ${ergOn ? 'border-[var(--brand)] text-[var(--text)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] enabled:hover:bg-[var(--raised)] enabled:hover:text-[var(--text)]'}`}
      onClick={toggleErgOrMode}
      disabled={!devices.ergAvailable}
      aria-pressed={ergOn}
      aria-keyshortcuts="E"
      title={devices.ergAvailable ? `ERG ${ergOn ? 'on' : 'off'} (E)` : CONNECT_TRAINER}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${ergOn ? 'bg-[var(--brand)]' : 'bg-[var(--border-strong)]'}`} />
      ERG {ergOn ? 'on' : 'off'}
    </button>
  );

  // One recording, many segments: free ride offers a workout; a workout can end and the ride carry on free.
  const segmentButton = freeRiding ? (
    <button type="button" className={`${primaryButtonClassName} !h-10 gap-2`} aria-haspopup="dialog" onClick={openPicker}>
      <Play aria-hidden="true" size={16} strokeWidth={1.8} />Start workout
    </button>
  ) : (
    <>
      <button type="button" className={`${secondaryButtonClassName} !h-10`} aria-haspopup="dialog" onClick={openPicker} title="Pick another workout to ride instead">Switch</button>
      <button type="button" className={`${secondaryButtonClassName} !h-10 gap-2`} onClick={endWorkout} title="End this workout and keep riding free">
        <SkipForward aria-hidden="true" size={16} strokeWidth={1.8} />End workout
      </button>
    </>
  );
  const controls = (
    <>
      {freeRiding ? null : (
        <>
          <div role="group" aria-label="Trainer control" className="flex items-center gap-2">
            {ergButton}
            {workoutStepper}
          </div>
          <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-[var(--border-strong)] sm:block" />
        </>
      )}
      <div role="group" aria-label="Ride" className="flex items-center gap-2">
        {segmentButton}
        <button type="button" className={`${status === 'paused' ? primaryButtonClassName : secondaryButtonClassName} !h-10 gap-2`} onClick={togglePause} aria-keyshortcuts="Space" title={`${status === 'paused' ? 'Resume' : 'Pause'} (Space)`}>
          {status === 'paused' ? <Play aria-hidden="true" size={16} strokeWidth={1.8} /> : <Pause aria-hidden="true" size={16} strokeWidth={1.8} />}
          {status === 'paused' ? 'Resume' : 'Pause'}
        </button>
        <button type="button" className={`${secondaryButtonClassName} !h-10 gap-2`} aria-haspopup="dialog" onClick={openFinish}>
          <Square aria-hidden="true" size={14} strokeWidth={1.8} />Finish
        </button>
      </div>
    </>
  );

  const avgValue = (value: number | null | undefined, unitText: string, color?: string) => (
    <span className="inline-flex items-baseline gap-1">
      <span className="ride-numeral !leading-none text-xl sm:text-[1.75rem]" style={{ color: value == null ? undefined : color }}>{display(value)}</span>
      {value != null ? <span className="text-[12px] text-[var(--text-muted)]">{unitText}</span> : null}
    </span>
  );
  const nowValue = (value: number | null, unitText: string, size: string, color?: string) => (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={`ride-numeral !leading-none ${size}`} style={{ color: value === null ? undefined : color }}>{display(value)}</span>
      {value !== null ? <span className="text-sm text-[var(--text-muted)]">{unitText}</span> : null}
    </span>
  );

  const rideClocks = (
    <dl aria-label="Time" className="flex shrink-0 items-end gap-5">
      <RideClock label="Elapsed" value={formatClock(timerSec)} />
      {remainingSec > 0 ? <RideClock label="Workout left" value={formatClock(remainingSec)} /> : null}
      <RideClock label={currentStep ? 'Block left' : 'Free ride'} value={formatClock(stepTime)} primary />
    </dl>
  );
  const entertainmentOn = entertainment !== 'off';
  // Phones show the course only; a remembered YouTube view opens it there.
  let entertainmentMode: EntertainmentMode | null = null;
  if (entertainment !== 'off') entertainmentMode = isPhone ? 'course' : entertainment;
  const entertainmentRide: EntertainmentRide = {
    sessionId: recording.sessionId ?? 0,
    userId,
    status: status === 'paused' ? 'paused' : 'running',
    obscured: connectionsOpen || sheetOpen || discardOpen || finishOpen || pickerOpen || pendingSwitch !== null,
    reading: live,
    threeSecondPowerWatts: threeSecond,
    targetWatts,
    ergOn,
    tone,
    blockLabel: stepLabel(stepIndex),
    blockLeftSec: currentStep ? stepTime : null,
    blockNumber: currentStep ? stepIndex + 1 : null,
    blockCount: plan.steps.length,
    blockColor: intervalColor,
    course: {
      id: recording.course?.id ?? courseChoice,
      distanceM: recording.distanceMeters,
      speedMps: recording.course?.speedMps ?? recording.samples.at(-1)?.spd ?? 0,
      atMs: status === 'running' ? recording.lastTickAtMs : null,
    },
  };
  const entertainmentStage = entertainmentMode ? (
    <EntertainmentStage
      mode={entertainmentMode}
      ride={entertainmentRide}
      inbox={youTubeInbox}
      trackActivity={trackActivity}
      onClose={() => setEntertainment('off')}
    />
  ) : null;
  // Phones have one view, so the button turns it on and off.
  const phoneEntertainmentButton = (
    <button
      type="button"
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-lg border transition-colors ${buttonFocusClassName} ${entertainmentOn ? 'border-[var(--brand)] text-[var(--text)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:bg-[var(--raised)] hover:text-[var(--text)]'}`}
      onClick={toggleEntertainment}
      aria-pressed={entertainmentOn}
      aria-keyshortcuts="V"
      aria-label="Ride a course"
      title={entertainmentOn ? 'Back to data only (V)' : 'Ride a course (V)'}
    >
      <Popcorn aria-hidden="true" size={16} strokeWidth={1.7} />
    </button>
  );
  const deviationMeter = deviation !== null ? (
    <div className="relative h-1.5 rounded-full bg-[var(--raised)]" role="meter" aria-label="Power versus target" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(deviation * 100)} aria-valuetext={delta ? `${Math.abs(delta)} watts ${delta > 0 ? 'above' : 'below'} target` : toneText}>
      <span aria-hidden="true" className="absolute -top-0.5 left-1/2 h-2.5 w-px bg-[var(--text-muted)]" />
      <span aria-hidden="true" className="ride-state-bar absolute top-0 h-1.5 rounded-full" style={{ left: `${50 + Math.min(0, deviation) * 50}%`, width: `${Math.abs(deviation) * 50}%`, background: toneColor }} />
    </div>
  ) : null;
  const toneLine = deviation !== null ? (
    <p className="text-[13px] font-medium" style={{ color: toneColor }}>
      {toneText}{delta !== null && tone !== 'on' ? <> by <span className="data">{Math.abs(delta)}&nbsp;W</span></> : null}
    </p>
  ) : null;
  const targetText = shownTarget ? (
    <span className="text-[13px] text-[var(--text-secondary)]">
      {ergOn && !controlMode && targetWatts !== null ? 'ERG target' : 'Target'}{' '}
      <span className="ride-numeral text-xl !text-[var(--text-secondary)]">{shownTarget.value}</span>
      {shownTarget.unit ? <span className="ml-1 text-[12px] text-[var(--text-muted)]">{shownTarget.unit}</span> : null}
    </span>
  ) : null;
  const finishedBanner = workoutFinished ? (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--brand)] bg-[var(--brand-tint)] px-4 py-3 sm:px-7">
      <p className="min-w-0 flex-1 basis-56 text-sm text-[var(--text)]">
        <span className="font-medium">Workout finished.</span>{' '}
        <span className="text-[var(--text-secondary)]">Keep riding free, start another workout, or save the ride now.</span>
      </p>
      <button type="button" className={`${secondaryButtonClassName} shrink-0`} aria-haspopup="dialog" onClick={openPicker}>Start workout</button>
      <button type="button" className={`${primaryButtonClassName} shrink-0`} onClick={finish}>Finish and save</button>
    </div>
  ) : null;

  if (isPhone) {
    const closeSheet = () => phoneSheetRef.current?.close();
    const sheetMetric = (label: string, value: string, unitText?: string, color?: string) => (
      <div className="min-w-0">
        <dt className="truncate text-[12px] text-[var(--text-secondary)]">{label}</dt>
        <dd className="mt-1 flex items-baseline gap-1"><span className="ride-numeral text-xl" style={{ color }}>{value}</span>{unitText && value !== '--' ? <span className="text-[12px] text-[var(--text-muted)]">{unitText}</span> : null}</dd>
      </div>
    );
    const phoneAvg = (label: string, power: number | null | undefined, heartRate: number | null | undefined) => (
      <div className="min-w-0">
        <p className="text-[12px] text-[var(--text-secondary)]">{label}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span className="inline-flex items-baseline gap-1"><span className="ride-numeral text-2xl">{display(power)}</span>{power != null ? <span className="text-[12px] text-[var(--text-muted)]">W</span> : null}</span>
          <span className="inline-flex items-baseline gap-1"><span className="ride-numeral text-2xl" style={{ color: heartRate != null ? 'var(--ride-hr)' : undefined }}>{display(heartRate)}</span>{heartRate != null ? <span className="text-[12px] text-[var(--text-muted)]">bpm</span> : null}</span>
        </p>
      </div>
    );
    const nextText = currentStep
      ? nextStep ? `next: ${stepLabel(stepIndex + 1)}${nextTargetText ?? ''}` : 'free ride next'
      : freeRideDetail;

    return (
      <div className={`ride-mode flex ${rideHeight} flex-col overflow-hidden ${inWorkspace ? 'workspace-container' : ''}`}>
        <header className={`flex h-14 shrink-0 items-center border-b border-[var(--border)] ${inWorkspace ? '' : 'px-2'} ${freeRiding ? 'gap-1 sm:gap-2' : 'gap-2'}`}>
          {backLink}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[15px] font-medium text-[var(--text)]">{sessionTitle}</h1>
            <div className={`flex items-center ${freeRiding ? 'gap-0.5 max-[430px]:[&_button>span:last-child]:hidden max-[430px]:[&_button>span:first-child]:inline-flex' : 'gap-1'}`}>
              <p className="text-[12px] text-[var(--text-muted)] max-[374px]:sr-only">{status === 'paused' ? 'Paused' : 'Riding'}</p>
              <RideDeviceStatusButton devices={devices} onOpen={openConnections} compact />
            </div>
          </div>
          {phoneEntertainmentButton}
          {freeRiding ? freeModeControl('phone') : ergButton}
          <button type="button" className={`${iconControlClassName} !size-11`} aria-label="More controls and data" aria-haspopup="dialog" onClick={openSheet}>
            <Ellipsis aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
        </header>

        {lostDevices.length ? (
          <p role="status" className="shrink-0 truncate border-b border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] px-4 py-1.5 text-[12px] text-[var(--text)]">
            {lostDevices.map((role) => RIDE_DEVICE_LABEL[role]).join(' and ')} disconnected. Reconnecting…
          </p>
        ) : null}
        {status === 'paused' ? <p role="status" className="shrink-0 border-b border-[var(--border)] bg-[var(--raised)] px-4 py-1.5 text-[12px] text-[var(--text)]">Paused. The timer is stopped.</p> : null}
        {startedNote ? <p role="status" className="shrink-0 border-b border-[var(--border)] bg-[var(--raised)] px-4 py-1.5 text-[12px] text-[var(--text)]">{startedNote}</p> : null}
        {finishedBanner}
        {checkpointWarning}

        <main id="ride" aria-label="Ride" className="flex min-h-0 flex-1 flex-col px-4">
          <section aria-label="Current block" className="shrink-0 pt-3">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="truncate text-base font-medium text-[var(--text)]">{stepLabel(stepIndex)}</h2>
                <p className="truncate text-[12px] text-[var(--text-secondary)]">
                  {currentStep ? `Block ${stepIndex + 1} of ${plan.steps.length}, ` : ''}<span className="data">{nextText}</span>
                </p>
              </div>
              <p className="flex shrink-0 items-baseline gap-1.5 text-[12px] text-[var(--text-secondary)]">
                <span className="ride-numeral !leading-none text-[1.75rem]">{formatClock(stepTime)}</span>
                {currentStep ? 'block left' : 'free ride'}
              </p>
            </div>
            {currentStep ? <ProgressBar value={stepProgress} label="Block progress" color={intervalColor} className="mt-2 h-1" /> : null}
            {coaching}
            {nextCue}
            <dl aria-label="Time" className="mt-2 flex items-baseline justify-between gap-3 text-[12px] text-[var(--text-secondary)]">
              <div className="flex items-baseline gap-1.5"><dt>Elapsed</dt><dd className="ride-numeral !leading-none text-lg">{formatClock(timerSec)}</dd></div>
              {remainingSec > 0 ? <div className="flex items-baseline gap-1.5"><dt>Workout left</dt><dd className="ride-numeral !leading-none text-lg">{formatClock(remainingSec)}</dd></div> : null}
            </dl>
          </section>

          <section aria-label="Ride metrics" className="shrink-0">
            <div className="pt-3">
              <div className="flex items-baseline justify-between gap-3 text-[12px] text-[var(--text-secondary)]">
                <span>3 s power</span>
                {shownTarget ? (
                  <span>
                    {ergOn && !controlMode && targetWatts !== null ? 'ERG target' : 'Target'}{' '}
                    <span className="ride-numeral text-xl !text-[var(--text-secondary)]">{shownTarget.value}</span>
                    {shownTarget.unit ? <span className="ml-0.5 text-[var(--text-muted)]">{shownTarget.unit}</span> : null}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className={`ride-numeral !leading-none ${entertainmentOn ? 'text-[3.75rem]' : 'text-[4.5rem]'}`}>{display(threeSecond)}</span>
                {threeSecond !== null ? <span className="text-base text-[var(--text-muted)]">W</span> : null}
              </p>
              {deviation !== null ? (
                <div className="mt-2 flex items-center gap-3">
                  <div className="relative h-1.5 flex-1 rounded-full bg-[var(--raised)]" role="meter" aria-label="Power versus target" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(deviation * 100)} aria-valuetext={delta ? `${Math.abs(delta)} watts ${delta > 0 ? 'above' : 'below'} target` : toneText}>
                    <span aria-hidden="true" className="absolute -top-0.5 left-1/2 h-2.5 w-px bg-[var(--text-muted)]" />
                    <span aria-hidden="true" className="ride-state-bar absolute top-0 h-1.5 rounded-full" style={{ left: `${50 + Math.min(0, deviation) * 50}%`, width: `${Math.abs(deviation) * 50}%`, background: toneColor }} />
                  </div>
                  <p className="shrink-0 text-[13px] font-medium" style={{ color: toneColor }}>
                    {tone === 'on' ? 'On target' : <span className="data">{delta !== null && delta > 0 ? '+' : '−'}{Math.abs(delta ?? 0)}&nbsp;W</span>}
                  </p>
                </div>
              ) : threeSecond === null ? (
                <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
                  {needsFtp ? 'Ride by feel. Add FTP in Profile to see watts.' : devices.trainer.status === 'connected' ? 'Waiting for power' : 'No power source connected'}
                </p>
              ) : null}
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-3">
              <div>
                <dt className="text-[12px] text-[var(--text-secondary)]">Heart rate</dt>
                <dd className="mt-1 flex items-baseline gap-1"><span className={`ride-numeral !leading-none ${entertainmentOn ? 'text-[2.5rem]' : 'text-[2.25rem]'}`} style={{ color: live.heartRateBpm !== null ? 'var(--ride-hr)' : undefined }}>{display(live.heartRateBpm)}</span>{live.heartRateBpm !== null ? <span className="text-[12px] text-[var(--text-muted)]">bpm</span> : null}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-[var(--text-secondary)]">Cadence</dt>
                <dd className="mt-1 flex items-baseline gap-1"><span className="ride-numeral !leading-none text-[2.25rem]">{display(live.cadenceRpm)}</span>{live.cadenceRpm !== null ? <span className="text-[12px] text-[var(--text-muted)]">rpm</span> : null}{cadenceTarget}</dd>
              </div>
            </dl>

            {entertainmentOn ? null : (
              <div className="mt-3 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-3">
                {phoneAvg(currentStep ? 'Block avg' : 'Free ride avg', lap?.averagePowerWatts, lap?.averageHeartRateBpm)}
                {phoneAvg(`${totalLabel} avg`, workout.averagePowerWatts, workout.averageHeartRateBpm)}
              </div>
            )}
          </section>

          {entertainmentOn ? (
            <div className="-mx-4 flex min-h-0 flex-1 flex-col px-2 pb-1 pt-2">{entertainmentStage}</div>
          ) : (
          <section aria-label="Workout profile" className="flex min-h-0 flex-1 flex-col pt-3">
            <div className="min-h-12 flex-1 pb-6 pt-2">
              <WorkoutProfileChart plan={chartPlan} positionSec={positionSec} buckets={buckets} domainSec={domainSec} heartRateMaxBpm={heartRateMaxBpm} activeStepIndex={currentStep ? stepIndex : null} biasPct={recording.biasPct} className="h-full" />
            </div>
          </section>
          )}
        </main>

        <footer className="shrink-0 border-t border-[var(--border)] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {noTrainerNote ? <p className="mb-2 text-[12px] text-[var(--text-muted)]">{noTrainerNote}</p> : null}
          {/* The segment action and Finish stay one tap away; the sheet keeps Switch workout and the data. */}
          <div className="mb-2 grid grid-cols-2 gap-2">
            {freeRiding ? (
              <button type="button" className={`${secondaryButtonClassName} !h-11 min-w-0 gap-2 !px-3`} aria-haspopup="dialog" onClick={openPicker}>
                <Play aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" /><span className="truncate">Start workout</span>
              </button>
            ) : (
              <button type="button" className={`${secondaryButtonClassName} !h-11 min-w-0 gap-2 !px-3`} onClick={endWorkout}>
                <SkipForward aria-hidden="true" size={16} strokeWidth={1.8} className="shrink-0" /><span className="truncate">End workout</span>
              </button>
            )}
            <button type="button" className={`${secondaryButtonClassName} !h-11 min-w-0 gap-2 !px-3`} aria-haspopup="dialog" onClick={openFinish}>
              <Square aria-hidden="true" size={14} strokeWidth={1.8} className="shrink-0" /><span className="truncate">Finish ride</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
          {freeRiding ? freeStepper && <div className="-ml-3">{freeStepper}</div> : (
            <div role="group" aria-label="Block navigation" className="flex gap-2">
              <button type="button" className={`${secondaryButtonClassName} !h-12 gap-1.5 !px-3`} onClick={goBack} disabled={!canGoBack} aria-label="Previous block">
                <SkipBack aria-hidden="true" size={16} strokeWidth={1.7} />Back
              </button>
              <button type="button" className={`${secondaryButtonClassName} !h-12 gap-1.5 !px-3`} onClick={skip} disabled={!currentStep} aria-label="Next block">
                Next<SkipForward aria-hidden="true" size={16} strokeWidth={1.7} />
              </button>
            </div>
          )}
          <button type="button" className={`${status === 'paused' ? primaryButtonClassName : secondaryButtonClassName} ml-auto !h-12 min-w-32 gap-2`} onClick={togglePause}>
            {status === 'paused' ? <Play aria-hidden="true" size={18} strokeWidth={1.8} /> : <Pause aria-hidden="true" size={18} strokeWidth={1.8} />}
            {status === 'paused' ? 'Resume' : 'Pause'}
          </button>
          </div>
        </footer>

        <dialog
          ref={attachSheet}
          onClose={() => setSheetOpen(false)}
          aria-labelledby="ride-sheet-title"
          className="fixed inset-x-0 bottom-0 top-auto m-0 max-h-[85dvh] w-full max-w-full overflow-y-auto rounded-t-2xl backdrop:bg-black/60 border-t border-[var(--border)] bg-[var(--surface)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 text-[var(--text)] shadow-[var(--shadow-overlay)]"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id="ride-sheet-title" className="text-base font-medium">Ride controls</h2>
            <button type="button" className={secondaryButtonClassName} autoFocus onClick={closeSheet}>Close</button>
          </div>

          {freeRiding ? null : (
            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <button type="button" className={`${secondaryButtonClassName} !h-12 w-full`} aria-haspopup="dialog" onClick={() => { closeSheet(); openPicker(); }}>Switch workout</button>
            </div>
          )}

          {workoutAdjustment && !freeRiding ? (
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
              <span className="text-sm text-[var(--text-secondary)]">{workoutAdjustment.label}</span>
              {workoutStepper}
            </div>
          ) : null}

          <section aria-labelledby="ride-sheet-data" className="mt-4 border-t border-[var(--border)] pt-4">
            <h3 id="ride-sheet-data" className="text-sm font-medium">All data</h3>
            <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-4">
              {sheetMetric('% FTP now', display(ftpPercent), '%')}
              {sheetMetric('Normalized', display(workout.normalizedPowerWatts), 'W')}
              {sheetMetric('Max power', display(workout.maxPowerWatts), 'W')}
              {sheetMetric('Block cadence', display(lap?.averageCadenceRpm), 'rpm')}
              {sheetMetric('Avg cadence', display(workout.averageCadenceRpm), 'rpm')}
              {sheetMetric('Max HR', display(workout.maxHeartRateBpm), 'bpm', workout.maxHeartRateBpm != null ? 'var(--ride-hr)' : undefined)}
              {sheetMetric('Work', display(workout.workKj), 'kJ')}
              {sheetMetric('TSS', display(workout.tss))}
              {sheetMetric('IF', display(workout.intensityFactor, 2))}
              {sheetMetric('Distance', workout.distanceMeters > 0 ? formatDistance(workout.distanceMeters) : '--')}
              {sheetMetric('Elapsed', formatClock(timerSec))}
              {sheetMetric('Plan left', formatClock(remainingSec))}
            </dl>
          </section>

          <div className="mt-5 flex flex-col gap-2 border-t border-[var(--border)] pt-4">
            <RideDeviceStatusButton devices={devices} onOpen={() => { closeSheet(); openConnections(); }} />
            {fullscreenSupported ? <button type="button" className={`${secondaryButtonClassName} !h-12 w-full`} onClick={() => { closeSheet(); toggleFullscreen(); }}>{fullscreen ? 'Exit full screen' : 'Full screen'}</button> : null}
          </div>
        </dialog>
        {connectionsDialog}
        {switchDialog}
        {finishDialog}
        {pickerDialog}
        {discardDialog}
      </div>
    );
  }

  const desktopControls = (
    <>
      <EntertainmentMenu
        value={entertainment}
        open={entertainmentMenuOpen}
        onOpenChange={setEntertainmentMenuOpen}
        onChoose={requestEntertainment}
      />
      <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-[var(--border-strong)] sm:block" />
      {controls}
    </>
  );
  const banners = (
    <>
      {lostDevices.length ? (
        <p role="status" className="border-b border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] px-5 py-2 text-[13px] text-[var(--text)] sm:px-7">
          {lostDevices.map((role) => RIDE_DEVICE_LABEL[role]).join(' and ')} disconnected. Still recording. Reconnecting…
        </p>
      ) : null}
      {status === 'paused' ? (
        <p role="status" className="border-b border-[var(--border)] bg-[var(--raised)] px-5 py-2 text-[13px] text-[var(--text)] sm:px-7">Paused. The timer is stopped.</p>
      ) : null}
      {startedNote ? <p role="status" className="border-b border-[var(--border)] bg-[var(--raised)] px-5 py-2 text-[13px] text-[var(--text)] sm:px-7">{startedNote}</p> : null}
      {finishedBanner}
    </>
  );
  const stateLabel = status === 'paused' ? 'Paused' : 'Riding';

  if (entertainmentOn) {
    const railLabel = 'text-[12px] text-[var(--text-secondary)]';
    const railCard = 'border-t border-[var(--border)] pt-3';
    const withRails = entertainmentMode !== 'course';
    const powerRail = (
      <div className="flex min-w-0 flex-col justify-center gap-4">
        <div className="space-y-2">
          <p className={railLabel}>Power</p>
          {nowValue(threeSecond, 'W', 'text-[2.75rem] xl:text-[3.25rem]')}
          {targetText ? <p>{targetText}</p> : null}
          {deviationMeter}
          {toneLine}
        </div>
        <div className={railCard}><p className={`${railLabel} mb-1.5`}>{currentStep ? 'Block avg' : 'Free ride avg'}</p>{avgValue(lap?.averagePowerWatts, 'W')}</div>
        <div className={railCard}><p className={`${railLabel} mb-1.5`}>{totalLabel} avg</p>{avgValue(workout.averagePowerWatts, 'W')}</div>
      </div>
    );
    const bodyRail = (
      <div className="flex min-w-0 flex-col justify-center gap-4">
        <div><p className={`${railLabel} mb-1.5`}>Heart rate</p>{nowValue(live.heartRateBpm, 'bpm', 'text-[2.5rem] xl:text-[3rem]', 'var(--ride-hr)')}</div>
        <div className={railCard}><p className={`${railLabel} mb-1.5`}>Cadence</p>{nowValue(live.cadenceRpm, 'rpm', 'text-[2.5rem] xl:text-[3rem]')}{cadenceTarget ? <p className="mt-1">{cadenceTarget}</p> : null}</div>
        <div className={railCard}><p className={`${railLabel} mb-1.5`}>{currentStep ? 'Block avg HR' : 'Avg HR'}</p>{avgValue(lap?.averageHeartRateBpm, 'bpm', 'var(--ride-hr)')}</div>
      </div>
    );
    return frame(stateLabel, desktopControls, (
      <>
        {banners}
        <div className={`flex min-h-0 w-full flex-1 flex-col gap-2 py-2 ${inWorkspace ? '' : 'px-4 sm:px-6'}`}>
          <section aria-label="Current block" className="shrink-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="min-w-0 flex-1 basis-40">
                <h2 className="truncate text-base font-medium text-[var(--text)]">{stepLabel(stepIndex)}</h2>
                <p className="truncate text-[13px] text-[var(--text-secondary)]">
                  {currentStep ? `Block ${stepIndex + 1} of ${plan.steps.length}` : freeRideDetail}
                  {currentStep ? <span className="data">{nextStep ? ` – next ${stepLabel(stepIndex + 1)}${nextTargetText ?? ''}` : ' – free ride next'}</span> : null}
                </p>
                {coaching}
                {nextCue}
              </div>
              {rideClocks}
              {freeRiding ? (
                <div className="flex flex-wrap items-center gap-2">
                  {freeModeControl('desktop')}
                  {freeStepper}
                  <p className="text-[13px] text-[var(--text-muted)]">{noTrainerNote ?? freeRideHint}</p>
                </div>
              ) : (
                <div role="group" aria-label="Block navigation" className="flex shrink-0 items-center gap-2 md:border-l md:border-[var(--border)] md:pl-6">
                  <button type="button" className={`${secondaryButtonClassName} !h-9 gap-2`} onClick={goBack} disabled={!canGoBack} aria-keyshortcuts="B" title="Go back to the previous block (B)">
                    <SkipBack aria-hidden="true" size={15} strokeWidth={1.7} />Previous
                  </button>
                  <button type="button" className={`${secondaryButtonClassName} !h-9 gap-2`} onClick={skip} disabled={!currentStep} aria-keyshortcuts="N" title="Skip to the next block (N)">
                    Next block<SkipForward aria-hidden="true" size={15} strokeWidth={1.7} />
                  </button>
                </div>
              )}
            </div>
            {currentStep ? <ProgressBar value={stepProgress} label="Block progress" color={intervalColor} className="h-1" /> : null}
          </section>

          {withRails ? (
            <section aria-label="Ride metrics" className="flex shrink-0 flex-wrap items-end gap-x-8 gap-y-2 lg:hidden">
              <div className="flex items-baseline gap-3">{nowValue(threeSecond, 'W', 'text-[2.25rem]')}{targetText}</div>
              {nowValue(live.heartRateBpm, 'bpm', 'text-[1.75rem]', 'var(--ride-hr)')}
              {nowValue(live.cadenceRpm, 'rpm', 'text-[1.75rem]')}
            </section>
          ) : null}

          <div className={`grid min-h-0 flex-1 gap-4 ${withRails ? 'lg:grid-cols-[9.5rem_minmax(0,1fr)_8rem] xl:grid-cols-[10rem_minmax(0,1fr)_8.5rem]' : ''}`}>
            {withRails ? <section aria-label="Power" className="hidden min-h-0 lg:flex">{powerRail}</section> : null}
            <div className="min-h-0 min-w-0">{entertainmentStage}</div>
            {withRails ? <section aria-label="Heart rate and cadence" className="hidden min-h-0 lg:flex">{bodyRail}</section> : null}
          </div>

          <section aria-label={timeline ? 'Ride profile' : 'Workout profile'} className="shrink-0 pt-3">
            {showStrip ? <RideSegmentStrip recording={recording} className="mb-3" /> : null}
            <WorkoutProfileChart plan={chartPlan} positionSec={positionSec} buckets={buckets} domainSec={domainSec} heartRateMaxBpm={heartRateMaxBpm} activeStepIndex={currentStep ? stepIndex : null} biasPct={recording.biasPct} className="mb-5 h-24 xl:h-28" />
          </section>
          <div className="shrink-0 border-t border-[var(--border)] pt-2 [@media(max-height:820px)]:hidden">{shortcutLegend}</div>
        </div>
      </>
    ), 'Ride', true);
  }

  const metric = (label: string, value: string, unitText: string | undefined, size: string, color?: string, hint?: ReactNode) => (
    <RideMetric label={label} value={value} unit={value === '--' ? undefined : unitText} size={size} color={value === '--' ? undefined : color} hint={hint} />
  );
  const averageSize = 'text-[1.75rem] xl:text-[2rem]';
  const nowSize = 'text-[2.5rem] xl:text-[3.25rem]';
  const detailSize = 'text-2xl';
  const columnClassName = 'min-w-0 lg:border-l lg:border-[var(--border)] lg:px-6 xl:px-9';

  return frame(stateLabel, desktopControls, (
    <>
      {banners}
      <div className={`flex w-full flex-1 flex-col ${inWorkspace ? '' : 'px-4 sm:px-8 xl:px-10'}`}>
        <div id="ride-data" className="grid gap-x-8 gap-y-6 border-b border-[var(--border)] py-5 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr] lg:gap-0">
          <section aria-labelledby="ride-now" className="min-w-0 sm:col-span-2 lg:col-span-1 lg:pr-6 xl:pr-9">
            <ColumnHeading id="ride-now" title="Now" />
            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <span className="sr-only">Power</span>
              {nowValue(threeSecond, 'W', 'text-[4rem] lg:text-[4.5rem] xl:text-[6rem]')}
              {shownTarget ? (
                <span className="whitespace-nowrap text-sm text-[var(--text-secondary)]">
                  {ergOn && !controlMode && targetWatts !== null ? 'ERG target' : 'Target'}{' '}
                  <span className="ride-numeral ml-1 text-[2rem] xl:text-[2.25rem]">{shownTarget.value}</span>
                  {shownTarget.unit ? <span className="ml-1 text-sm text-[var(--text-muted)]">{shownTarget.unit}</span> : null}
                </span>
              ) : null}
            </div>
            {deviation !== null ? (
              <div className="mt-4 space-y-2.5">
                <div className="relative h-3 rounded-full bg-[var(--raised)]" role="meter" aria-label="Power versus target" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(deviation * 100)} aria-valuetext={delta ? `${Math.abs(delta)} watts ${delta > 0 ? 'above' : 'below'} target` : toneText}>
                  <span aria-hidden="true" className="absolute -top-1 left-1/2 h-5 w-0.5 -translate-x-1/2 bg-[var(--text-muted)]" />
                  <span aria-hidden="true" className="ride-state-bar absolute top-0 h-3 min-w-2 rounded-full" style={{ [deviation < 0 ? 'right' : 'left']: '50%', width: `${Math.abs(deviation) * 50}%`, background: toneColor }} />
                </div>
                <p className="text-xl font-medium leading-tight" style={{ color: toneColor }}>
                  {toneText}{delta !== null && tone !== 'on' ? <> by <span className="data">{Math.abs(delta)}&nbsp;W</span></> : null}
                </p>
              </div>
            ) : threeSecond === null ? (
              <p className="mt-3 text-sm text-[var(--text-secondary)]">
                {needsFtp ? (
                  <>Ride by feel. <Link href={PROFILE_FTP_HREF} className="text-[var(--text)] underline underline-offset-2 hover:text-[var(--brand)]">Add FTP in Profile</Link> to see watts.</>
                ) : devices.trainer.status === 'connected' ? 'Waiting for power' : 'No power source connected'}
              </p>
            ) : null}
            <dl className="mt-5 grid grid-cols-3 gap-x-4">
              {metric('Heart rate', display(live.heartRateBpm), 'bpm', nowSize, 'var(--ride-hr)')}
              {metric('Cadence', display(live.cadenceRpm), 'rpm', nowSize, undefined, cadenceTarget)}
              {metric('% of FTP', display(ftpPercent), '%', nowSize)}
            </dl>
          </section>

          <section aria-labelledby="ride-block" className={columnClassName}>
            <ColumnHeading id="ride-block" title={currentStep ? 'This block' : 'Free ride'} detail={currentStep ? `${stepLabel(stepIndex)} – ${stepIndex + 1} of ${plan.steps.length}` : freeRideDetail} />
            {coaching ? <div className="mb-2.5">{coaching}</div> : null}
            <ColumnClock value={formatClock(stepTime)} detail={currentStep ? `left of ${formatClock(currentStep.durationSec)}` : 'ridden'} />
            {currentStep ? <ProgressBar value={stepProgress} label="Block progress" color={intervalColor} className="mt-3.5 h-1.5" /> : <div aria-hidden="true" className="mt-3.5 h-1.5" />}
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
              {metric('Avg power', display(lap?.averagePowerWatts), 'W', averageSize)}
              {metric('Avg heart rate', display(lap?.averageHeartRateBpm), 'bpm', averageSize, 'var(--ride-hr)')}
              {moreData ? metric('Avg cadence', display(lap?.averageCadenceRpm), 'rpm', detailSize) : null}
            </dl>
            {currentStep ? (
              <p className="mt-5 break-words text-base text-[var(--text)]">
                <span className="text-[var(--text-secondary)]">Next </span>
                {nextStep ? <><span aria-hidden="true" className="mr-2 inline-block h-3.5 w-1 rounded-full align-[-1px]" style={{ background: stepSwatchColor(nextStep, plan.ftpWatts) }} />{stepLabel(stepIndex + 1)}<span className="data">{nextTargetText ?? (nextStep.controlMode === 'free' ? '' : ` – Z${nextStep.zone}`)} – {shortDuration(nextStep.durationSec)}</span></> : 'Free ride'}
              </p>
            ) : null}
            {nextCue}
            {freeRiding ? (
              <div className="grid justify-items-start gap-2">
                {freeModeControl('desktop')}
                {freeStepper}
                <p className="text-[14px] text-[var(--text-muted)]">{freeRideHint}</p>
                {noTrainerNote ? <p className="text-[13px] text-[var(--text-muted)]">{noTrainerNote}</p> : null}
              </div>
            ) : (
              <div role="group" aria-label="Block navigation" className="mt-3.5 flex flex-wrap items-center gap-2">
                <button type="button" className={`${secondaryButtonClassName} !h-10 gap-2 lg:max-xl:!px-2.5`} onClick={goBack} disabled={!canGoBack} aria-keyshortcuts="B" title="Go back to the previous block (B)">
                  <SkipBack aria-hidden="true" size={16} strokeWidth={1.7} />Previous
                </button>
                <button type="button" className={`${secondaryButtonClassName} !h-10 gap-2 lg:max-xl:!px-2.5`} onClick={skip} disabled={!currentStep} aria-keyshortcuts="N" title="Skip to the next block (N)">
                  Next block<SkipForward aria-hidden="true" size={16} strokeWidth={1.7} />
                </button>
              </div>
            )}
          </section>

          <section aria-labelledby="ride-workout" className={`${columnClassName} lg:!pr-0`}>
            <ColumnHeading id="ride-workout" title={freeRiding ? 'Ride' : 'Workout'} detail={freeRiding ? rideParts : sessionTitle} />
            {remainingSec > 0
              ? <ColumnClock value={formatClock(remainingSec)} detail={`left of ${formatClock(plan.totalSec)}`} />
              : <ColumnClock value={formatClock(timerSec)} detail="elapsed" />}
            {freeRiding ? null : <ProgressBar value={plan.totalSec > 0 ? positionSec / plan.totalSec : 1} label="Workout progress" className="mt-3.5 h-1.5" />}
            <dl className={`mt-4 grid gap-x-4 gap-y-4 grid-cols-2 ${moreData ? 'xl:grid-cols-3' : ''}`}>
              {metric('Avg power', display(workout.averagePowerWatts), 'W', averageSize)}
              {metric('Avg heart rate', display(workout.averageHeartRateBpm), 'bpm', averageSize, 'var(--ride-hr)')}
              {remainingSec > 0 ? metric('Elapsed', formatClock(timerSec), undefined, averageSize) : null}
              {moreData ? (
                <>
                  {metric('Avg cadence', display(workout.averageCadenceRpm), 'rpm', detailSize)}
                  {metric('Normalized', display(workout.normalizedPowerWatts), 'W', detailSize)}
                  {metric('TSS', display(workout.tss), undefined, detailSize)}
                  {metric('Work', display(workout.workKj), 'kJ', detailSize)}
                  {metric('Max power', display(workout.maxPowerWatts), 'W', detailSize)}
                </>
              ) : null}
            </dl>
            <button type="button" className={`mt-4 inline-flex items-center gap-1.5 rounded-md text-sm text-[var(--text-secondary)] hover:text-[var(--text)] ${buttonFocusClassName}`} aria-expanded={moreData} aria-controls="ride-data" onClick={toggleMoreData}>
              {moreData ? 'Less data' : 'More data'}
              {moreData ? <ChevronUp aria-hidden="true" size={15} /> : <ChevronDown aria-hidden="true" size={15} />}
            </button>
          </section>
        </div>

        <section aria-label={timeline ? 'Ride profile' : 'Workout profile'} className="flex flex-1 flex-col pb-5 pt-5">
          {showStrip ? <RideSegmentStrip recording={recording} className="mb-3" /> : null}
          <WorkoutProfileChart plan={chartPlan} positionSec={positionSec} buckets={buckets} domainSec={domainSec} heartRateMaxBpm={heartRateMaxBpm} activeStepIndex={currentStep ? stepIndex : null} biasPct={recording.biasPct} className="mb-6 min-h-36 flex-1" />
        </section>

        <div className="border-t border-[var(--border)] pb-5 pt-3 [@media(max-height:820px)]:hidden">{shortcutLegend}</div>
      </div>
    </>
  ), 'Ride');
}

function threeSecondPower(recording: RideRecording, live: RideReading): number | null {
  const values = recording.samples.slice(-3).map((sample) => sample.p).filter((value): value is number => value !== null);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : live.powerWatts;
}
