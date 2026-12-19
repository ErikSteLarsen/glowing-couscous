'use client';

import { formatClock } from '@/lib/format-duration';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { PowerValue } from '@/components/PowerValue';
import { RideDisplay, useRideDisplay } from '@/components/ride/RideDisplay';
import { RideHeaderRow, RideMoreIcon, rideMoreButtonClassName, type RideHeaderControl } from '@/components/ride/RideHeaderRow';
import { RideMoreMenu } from '@/components/ride/RideMoreMenu';
import { PHONE_VIEW_CHOICES } from '@/components/ride/entertainment/EntertainmentMenu';
import { wattZone } from '@/lib/power-zone';
import { getTempoZoneMeta } from '@/lib/tempo-blocks';
import Link from 'next/link';
import { ChevronDown, ChevronUp, CircleMinus, CirclePlus, Info, Maximize, Minimize, Minus, Pause, Play, Plus, SkipBack, SkipForward, Square, X } from 'lucide-react';
import { BackLink, buttonFocusClassName, getSegmentedChoiceClassName, iconButtonClassName, pageHeadingClassName, primaryButtonClassName, secondaryButtonClassName } from '@/components/ui';
import type { BackTarget } from '@/lib/app-navigation';
import { UnsavedRidesNotice } from '@/components/UnsavedRidesNotice';
import { DiscardRideDialog } from '@/components/ride/DiscardRideDialog';
import { MAX_ACTIVITY_IMPORT_DURATION_SEC } from '@/lib/activity-import-limits';
import { formatDistance } from '@/lib/format-distance';
import { intensityColor } from '@/lib/intensity-color';
import { RideDeviceManager } from '@/lib/ride/bluetooth';
import { rideNow, startRideTicker } from '@/lib/ride/ride-clock';
import { isRecordId } from '@/lib/route-params';
import { postRideImport, within } from '@/lib/ride/ride-upload';
import { chooseRecovery, createRideSync, discardRideDraft, fetchRideDraft, fetchRideDrafts, type RideSyncState } from '@/lib/ride/ride-sync';
import { StayAwakeHint, useStayAwake } from '@/components/StayAwake';
import { currentBluetoothBlocker, currentBluetoothCaution, type BluetoothBlocker } from '@/lib/ride/bluetooth-support';
import { cadenceTargetHint, planHasPowerTargets, planSignature, stepWattsText, targetWattsAt, type RidePlan } from '@/lib/ride/ride-plan';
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
  subscribeToRideCheckpointEvents,
  downloadRideBackup,
  readStoredRides,
  rideStorageKey,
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
import { RideWorkoutPicker, type PickedWorkout } from '@/components/ride/RideWorkoutPicker';
import { fetchRideWorkout } from '@/lib/ride/ride-workout-client';
import { WorkoutProfileChart } from './WorkoutProfileChart';
import { StravaPostAction } from '@/components/StravaPostAction';
import { EntertainmentStage, type YouTubeInbox } from '@/components/ride/entertainment/EntertainmentStage';
import { RideMenu } from '@/components/ride/RideMenu';
import { EntertainmentMenu } from '@/components/ride/entertainment/EntertainmentMenu';
import type { ActivityCheck, EntertainmentMode, EntertainmentRide, TrackActivity } from '@/components/ride/entertainment/types';
import { useYouTubeInbox, type IncomingYouTubeVideo } from '@/components/ride/entertainment/youtube/use-youtube-inbox';
import { ErgHint } from '@/components/ride/ErgHint';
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
/** How long a save waits for the device copy before uploading or after the server confirmed it. */
const CHECKPOINT_WAIT_MS = 5_000;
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

/** How long writes may fail before the rider is told the ride is only on this device for now. */
const OFFLINE_NOTICE_SEC = 30;

/**
 * What the rider needs to know about the online copy while riding; null while all is well. Short dropouts stay
 * quiet: the device copy holds the ride and the backlog uploads when the connection returns.
 */
function rideSyncNotice(state: RideSyncState, deviceFailed: boolean): string | null {
  if (state.kind === 'offline' && state.behindSec >= OFFLINE_NOTICE_SEC) {
    return deviceFailed
      ? 'You’re offline and this device can’t store the ride either. Keep this tab open until the connection returns.'
      : 'You’re offline. The ride is kept on this device and goes online when the connection returns.';
  }
  if (state.kind !== 'stopped') return null;
  switch (state.reason) {
    case 'taken-over': return 'This ride continues on another device. What you record here stays on this device.';
    case 'saved-elsewhere': return 'This ride was saved from another device. What you record here stays on this device.';
    case 'discarded-elsewhere': return 'This ride was discarded on another device. What you record here stays on this device.';
    case 'other-account': return 'Another account is signed in now, so this ride is kept on this device only. Sign in to the account it belongs to and reload.';
    case 'limit': return 'Too many unsaved rides are kept online, so this one is kept on this device only. Save or discard older rides.';
    case 'signed-out': return 'You’re signed out, so this ride is kept on this device only. Sign in again in another tab to keep it online.';
    case 'rejected': return 'TempoBuilder couldn’t keep this ride online. It is kept on this device.';
    default: return null;
  }
}

const display = (value: number | null | undefined, digits = 0) => value === null || value === undefined ? '--' : value.toFixed(digits);

const TONE_VAR = { on: 'var(--ride-on)', over: 'var(--ride-over)', under: 'var(--ride-under)', none: 'var(--text)' } as const;

function subscribeFullscreen(onChange: () => void) {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

const iconControlClassName = `inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--text-secondary)] transition-colors enabled:hover:bg-[var(--raised)] enabled:hover:text-[var(--text)] disabled:cursor-not-allowed disabled:opacity-40 ${buttonFocusClassName}`;

type RideHeaderControls = { controls: Array<{ id: RideHeaderControl; node: ReactNode }>; more: ReactNode };

/** One choice of a few in the phone's ride controls sheet. */
function SheetChoices<Value extends string>({ label, choices, value, onChoose }: {
  label: string;
  choices: ReadonlyArray<{ id: Value; label: string }>;
  value: Value;
  onChoose: (choice: Value) => void;
}) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-2 text-sm text-[var(--text-secondary)]">{label}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <button key={choice.id} type="button" className={`${getSegmentedChoiceClassName(choice.id === value, 'default', 'content')} !min-h-11 !px-3`} aria-pressed={choice.id === value} onClick={() => onChoose(choice.id)}>{choice.label}</button>
        ))}
      </div>
    </div>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="data inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-[var(--border-strong)] px-1.5 text-xs text-[var(--text)]">{children}</kbd>;
}

function Stat({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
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

const TRAINER_CHOICES = FREE_TRAINER_MODES.map(id => ({ id, label: FREE_MODE_LABELS[id] }));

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
  const [dismissedErgHint, setDismissedErgHint] = useState<string | null>(null);
  const [manager] = useState(() => new RideDeviceManager());
  const devices = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot);
  const browserBlocker = useSyncExternalStore(subscribeNever, currentBluetoothBlocker, () => null);
  const bluetoothBlocker = browserBlocker ?? devices.blocker;
  const bluetoothCaution = useSyncExternalStore(subscribeNever, currentBluetoothCaution, () => null);
  const fullscreen = useSyncExternalStore(subscribeFullscreen, () => Boolean(document.fullscreenElement), () => false);
  const fullscreenSupported = useSyncExternalStore(subscribeNever, () => Boolean(document.fullscreenEnabled), () => false);
  // A free ride reads its remembered trainer setting here; the setup screen shows it only after hydration.
  const [recording, setRecording] = useState<RideRecording>(newRecording);
  /** `onlineSec`: seconds of this ride kept online; `online`: the copy came from the server, not this device. */
  const [recovered, setRecovered] = useState<(StoredRide & { compatible: boolean; online: boolean; onlineSec: number | null }) | null>(null);
  const [checkpointAccess, setCheckpointAccess] = useState<'checking' | 'ready' | 'busy' | 'unavailable' | 'degraded' | 'read-only'>('checking');
  const [accessAttempt, setAccessAttempt] = useState(0);
  const [checkpointFailed, setCheckpointFailed] = useState(false);
  /** Set when a discarded ride's online copy could not be removed; it stays listed with the unsaved rides. */
  const [onlineCopyKept, setOnlineCopyKept] = useState(false);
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
  const [syncState, setSyncState] = useState<RideSyncState>({ kind: 'idle' });
  const rideSync = useMemo(() => createRideSync({ athleteId: userId, onState: setSyncState }), [userId]);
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
  const settings = useRideDisplay();
  const show = settings.options;
  const displayRef = useRef<HTMLDialogElement>(null);
  const [displayOpen, setDisplayOpen] = useState(false);
  const attachDisplay = useCallback((node: HTMLDialogElement | null) => {
    displayRef.current = node;
    if (!node) setDisplayOpen(false);
  }, []);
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
  const [openMenu, setOpenMenu] = useState<'trainer' | 'view' | 'more' | null>(null);
  /** Header controls that don't fit on its row; they are in the menu instead. */
  const [collapsedControls, setCollapsedControls] = useState<readonly RideHeaderControl[]>([]);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const shortcutsRef = useRef<HTMLDialogElement>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const attachShortcuts = useCallback((node: HTMLDialogElement | null) => {
    shortcutsRef.current = node;
    if (!node) setShortcutsOpen(false);
  }, []);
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
    else setOpenMenu('view');
  }, [entertainment, isPhone, requestEntertainment, setEntertainment]);

  useEffect(() => () => pendingSaveRef.current?.abort(), []);

  const checkpoint = useCallback((next: RideRecording, force = false) => {
    if (discarding.current || checkpointAccess !== 'ready') return;
    void checkpointWriter.write(next, Date.now(), force, performance.now())?.then((saved) => setCheckpointFailed(!saved));
  }, [checkpointAccess, checkpointWriter]);

  const commit = useCallback((next: RideRecording, persist = false) => {
    const previous = recordingRef.current;
    recordingRef.current = next;
    setRecording(next);
    const force = persist || next.laps !== previous.laps || next.status !== previous.status;
    if (persist || next.status === 'running') {
      checkpoint(next, force);
    }
    // The server copy is kept whatever this device's storage can do: it matters most when that fails.
    if (!discarding.current && !savedRef.current) rideSync.update(next, { force });
  }, [checkpoint, rideSync]);

  useEffect(() => {
    let cancelled = false;
    let release: () => void;
    const untilUnmount = new Promise<void>((resolve) => { release = resolve; });
    const loadCheckpoint = async (locked: boolean) => {
      if (cancelled) return;
      const [{ rides: [local], complete }, drafts] = await Promise.all([readStoredRides(userId, initialSessionId), fetchRideDrafts(userId, initialSessionId)]);
      // Continue on the ride list names the online ride to open here.
      const resume = Number(new URLSearchParams(window.location.search).get('resume')) || undefined;
      const choice = chooseRecovery(local, drafts ?? [], resume);
      let match: (StoredRide & { online: boolean; onlineSec: number | null }) | undefined = local && choice.use === 'local' ? { ...local, online: false, onlineSec: choice.onlineSec } : undefined;
      if (choice.use === 'online') {
        const downloaded = await fetchRideDraft(userId, choice.draft.startedAtMs);
        // An online copy that can't be downloaded now leaves this device's copy, if any, in charge.
        match = downloaded
          ? { key: rideStorageKey(userId, initialSessionId), legacy: false, online: true, onlineSec: downloaded.recording.timerSec, ...downloaded }
          // The online copy is longer; this device's copy says nothing about what the server holds of it.
          : local && { ...local, online: false, onlineSec: null };
      }
      if (match?.recording.startedAtMs != null && match.onlineSec !== null) rideSync.prime(match.recording.startedAtMs, match.onlineSec);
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
  }, [accessAttempt, addWorkout, checkpointWriter, initialSessionId, rideSync, userId]);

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
    const unsubscribe = manager.subscribeReadings(() => {
      const current = recordingRef.current;
      if (current.status !== 'running') return;
      const next = recordReading(current, planFor(current), rideNow(), manager.getReading());
      if (next.timerSec !== current.timerSec || next.elapsedSec !== current.elapsedSec) {
        commit(next, next.status === 'finished');
      } else {
        recordingRef.current = next;
      }
    });
    const syncClock = (persist = false) => {
      const current = recordingRef.current;
      if (current.status !== 'running' && current.status !== 'paused') return;
      const now = rideNow();
      const reading = manager.getReading();
      if (!persist) setLive(reading);
      const next = tick(current, planFor(current), now, reading);
      if (next !== current || persist) commit(next, persist || next.status === 'finished');
    };
    const stopTicker = startRideTicker(syncClock, SAMPLE_INTERVAL_MS);
    const unsubscribeFromPage = subscribeToRideCheckpointEvents(syncClock);
    // After the clock's own page-hide handler has recorded the last second: send it before the page may be gone.
    const onHide = () => {
      if (document.visibilityState === 'hidden') rideSync.flushOnHide();
    };
    const onPageHide = () => rideSync.flushOnHide();
    const onOnline = () => rideSync.online();
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('online', onOnline);
    return () => {
      unsubscribe();
      stopTicker();
      unsubscribeFromPage();
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('online', onOnline);
      const current = recordingRef.current;
      if (current.status === 'running' || current.status === 'paused') {
        const now = rideNow();
        const next = tick(current, planFor(current), now, manager.getReading());
        checkpoint(next, true);
      }
    };
  }, [active, checkpoint, commit, manager, planFor, rideSync]);

  // With a trainer, the ride and its clock start at the first watts after Start, not while the rider gets on the bike.
  const [startRequested, setStartRequested] = useState(false);
  const trainerPaired = devices.trainer.status === 'connected' || devices.trainer.status === 'reconnecting';
  const waitingForPower = startRequested && status === 'ready' && trainerPaired;

  // Awake from Start until the ride is saved or discarded, paused or not.
  const stayAwake = useStayAwake(waitingForPower || status === 'running' || status === 'paused' || (status === 'finished' && saveState.kind !== 'saved'));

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
    // Waiting counts as running, so a silent trainer is refreshed and offers Reconnect before the ride begins.
    manager.setRunning(status === 'running' || waitingForPower);
    if (status === 'finished') {
      manager.finish();
      return;
    }
    const decision = decideTrainerCommand({ status, biasPct, ergEnabled, freeTrainerMode, freeGradePct, commandStepIndex, targetWatts, controlMode }, lastCommandRef.current);
    if (!decision) return;
    lastCommandRef.current = decision.last;
    manager.setCommand(decision.command);
  }, [biasPct, commandStepIndex, controlMode, ergEnabled, freeGradePct, freeTrainerMode, manager, status, targetWatts, waitingForPower]);

  const begin = useCallback(() => {
    if (checkpointAccess !== 'ready') return;
    setStartRequested(false);
    const current = recordingRef.current;
    if (current.sessionId === null) rememberFreeSetting(current);
    commit(startRecording(setCourse(current, courseChoice), planFor(current), rideNow()), true);
  }, [checkpointAccess, commit, planFor, courseChoice]);
  const start = () => {
    if (trainerPaired && !(manager.getReading().powerWatts ?? 0)) setStartRequested(true);
    else begin();
  };
  useEffect(() => {
    if (!waitingForPower) return;
    return manager.subscribeReadings(() => {
      if (manager.getReading().powerWatts) begin();
    });
  }, [begin, manager, waitingForPower]);

  const togglePause = useCallback(() => {
    const current = recordingRef.current;
    const now = rideNow();
    if (current.status === 'running') commit(pauseRecording(current, planFor(current), now, manager.getReading()), true);
    else if (current.status === 'paused') commit(resumeRecording(current, planFor(current), now), true);
  }, [commit, manager, planFor]);

  const skip = useCallback(() => {
    const now = rideNow();
    commit(advanceStep(recordingRef.current, planFor(recordingRef.current), now, manager.getReading()), true);
  }, [commit, manager, planFor]);
  const goBack = useCallback(() => {
    const now = rideNow();
    commit(previousStep(recordingRef.current, planFor(recordingRef.current), now, manager.getReading()), true);
  }, [commit, manager, planFor]);
  const adjustTrainer = useCallback((delta: number) => {
    const now = rideNow();
    const current = tick(recordingRef.current, planFor(recordingRef.current), now, manager.getReading());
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
    const now = rideNow();
    const current = tick(recordingRef.current, planFor(recordingRef.current), now, manager.getReading());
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
      const now = rideNow();
      const caughtUp = tick(current, planFor(current), now, manager.getReading());
      commit(currentSegment(caughtUp).kind === 'workout' ? setErg(caughtUp, !caughtUp.ergEnabled) : caughtUp, true);
    }
  }, [chooseFreeMode, commit, manager, planFor]);

  const trainerMenu = freeRiding ? (
    <RideMenu
      label="Trainer mode"
      shortcut="E"
      choices={TRAINER_CHOICES}
      value={freeTrainerMode}
      open={openMenu === 'trainer' && !collapsedControls.includes('trainer')}
      onOpenChange={open => setOpenMenu(open ? 'trainer' : null)}
      onChoose={chooseFreeMode}
    />
  ) : null;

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
    const now = rideNow();
    // Finish the outgoing segment on the plan it followed, then follow the revision just loaded (it may have been edited).
    const outgoing = planFor(current);
    addWorkout(picked);
    commit(startWorkoutSegment(current, outgoing, { sessionId: picked.sessionId, title: picked.title, plan: picked.plan }, now, manager.getReading()), true);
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
    const now = rideNow();
    commit(endWorkoutSegment(current, planFor(current), now, manager.getReading()), true);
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
      // The upload carries the ride from memory; a device store that never answers must not hold it back.
      await within(checkpointWriter.flush(), CHECKPOINT_WAIT_MS, false);
      const body = JSON.stringify(toImportPayload(current));
      for (let attempt = 1; !signal.aborted; attempt += 1) {
        setSaveState({ kind: 'saving', attempt });
        // A lost or timed-out response can be retried with the same import fingerprint.
        const result = await postRideImport(body, { signal });
        if (signal.aborted || result.kind === 'aborted') return;
        const response = result.kind === 'response' ? result.response : null;
        const payload = result.kind === 'response' ? result.payload as { sessionId?: unknown; duplicate?: unknown; activityId?: unknown; title?: unknown; error?: unknown } | null : null;
        // The server returns the primary workout or the Free ride entry it created. A duplicate returns the existing entry.
        const savedSessionId = isRecordId(payload?.sessionId) ? payload.sessionId : null;
        if (response?.ok && payload && savedSessionId !== null) {
          savedRef.current = true;
          // The importer removed the server copy along with saving the ride.
          rideSync.stop('saved');
          setCheckpointFailed(false);
          const cleared = await within(checkpointWriter.acknowledge(current, savedSessionId, checkpointAccess !== 'ready'), CHECKPOINT_WAIT_MS, false);
          setSaveState({
            kind: 'saved',
            sessionId: savedSessionId,
            note: !cleared ? 'A device copy may still appear under unsaved rides.' : payload.duplicate === true ? 'This ride was already saved.' : null,
            activityId: isRecordId(payload.activityId) ? payload.activityId : null,
            title: typeof payload.title === 'string' && payload.title ? payload.title : null,
          });
          return;
        }
        const retryable = !response || response.status >= 500 || response.status === 429;
        if (!retryable || attempt >= SAVE_RETRY_LIMIT) {
          const error = response?.ok ? 'TempoBuilder could not confirm that this ride was saved.'
            : typeof payload?.error === 'string' ? payload.error
              : response ? 'TempoBuilder could not save this ride.'
                : result.kind === 'timeout' ? 'TempoBuilder did not answer in time.' : 'Could not reach TempoBuilder.';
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
  }, [checkpointAccess, checkpointWriter, rideSync]);

  const finish = useCallback(() => {
    const current = recordingRef.current;
    if (current.status !== 'running' && current.status !== 'paused') return;
    const now = rideNow();
    const finished = finishRecording(current, planFor(current), now, manager.getReading());
    commit(finished, true);
    if (finished.timerSec > 0) void save();
  }, [commit, manager, planFor, save]);

  const discard = async () => {
    if (pendingSaveRef.current || savedRef.current) return 'This ride is being saved or has already been saved.';
    discarding.current = true;
    try {
      const discarded = recovered?.recording ?? recordingRef.current;
      rideSync.stop('discarded');
      // Offline, the online copy stays and is listed with the unsaved rides, where it can be discarded later.
      const removedOnline = discarded.startedAtMs === null || await discardRideDraft(userId, discarded.startedAtMs, { upToSec: discarded.timerSec });
      if (!await checkpointWriter.clear(initialSessionId)) return RIDE_CLEANUP_FAILED;
      setOnlineCopyKept(!removedOnline);
      setRecovered(null);
      setSaveState({ kind: 'idle' });
      setCheckpointFailed(false);
      setDismissedErgHint(null);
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
      if (shortcutsRef.current?.open || displayRef.current?.open || discardOpen || connectionsRef.current?.open || switchDialogRef.current?.open || finishDialogRef.current?.open || phoneSheetRef.current?.open || pickerRef.current?.open || event.metaKey || event.ctrlKey || event.altKey || target?.closest('input, textarea, select, [contenteditable="true"], [role="menu"]')) return;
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
    ? 'Saving adds this ride to My activities as one activity. A workout is marked as done when you ride at least half of its timed duration.'
    : 'Saving adds this free ride to My activities as one activity.';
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
        <button type="button" className={secondaryButtonClassName} onClick={() => finishDialogRef.current?.close()}>Cancel</button>
        <button type="button" className={primaryButtonClassName} onClick={() => { finishDialogRef.current?.close(); finish(); }}>Finish and save</button>
      </div>
    </dialog>
  );

  const shortcuts = [
    { keys: ['Space'], action: 'Pause / resume' },
    { keys: ['B', 'N'], action: 'Previous / next block' },
    { keys: ['E'], action: freeRiding ? 'Trainer mode' : 'Toggle ERG' },
    { keys: ['+', '−'], action: freeRiding ? 'Watts / incline' : 'Intensity / incline' },
    { keys: ['V'], action: 'Entertainment' },
    ...(fullscreenSupported ? [{ keys: ['F'], action: 'Full screen' }] : []),
  ];
  const openShortcuts = () => {
    shortcutsRef.current?.showModal();
    setShortcutsOpen(true);
  };
  const shortcutsButton = (
    <button
      type="button"
      className={`${iconControlClassName} max-md:size-11`}
      aria-label="Keyboard shortcuts"
      title="Keyboard shortcuts"
      aria-haspopup="dialog"
      onClick={event => {
        event.currentTarget.focus();
        openShortcuts();
      }}
    >
      <Info aria-hidden="true" size={18} strokeWidth={1.6} />
    </button>
  );
  const shortcutsDialog = (
    <dialog
      ref={attachShortcuts}
      aria-labelledby="ride-shortcuts-title"
      onClose={() => setShortcutsOpen(false)}
      className="tempobuilder-alert-dialog max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)] shadow-[var(--shadow-overlay)]"
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id="ride-shortcuts-title" className="text-lg font-medium">Keyboard shortcuts</h2>
        <button type="button" className={`${iconButtonClassName} !size-11`} autoFocus aria-label="Close" onClick={() => shortcutsRef.current?.close()}>
          <X aria-hidden="true" size={18} />
        </button>
      </div>
      <dl className="divide-y divide-[var(--border)] text-sm text-[var(--text-secondary)]">
        {shortcuts.map(({ keys, action }) => (
          <div key={keys[0]} className="flex min-h-11 items-center justify-between gap-3">
            <dt>{action}</dt>
            <dd className="flex gap-1.5">{keys.map(key => <Kbd key={key}>{key}</Kbd>)}</dd>
          </div>
        ))}
      </dl>
    </dialog>
  );

  const openDisplay = () => {
    setDisplayOpen(true);
    displayRef.current?.showModal();
  };
  const displayDialog = (
    <dialog ref={attachDisplay} aria-label="Ride display" onClose={() => setDisplayOpen(false)} className="tempobuilder-alert-dialog max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-[var(--text)]">
      <RideDisplay settings={settings} visible={entertainment === 'course' ? ['heart', 'cadence', 'clocks', 'profile']
        : entertainment !== 'off' ? ['heart', 'cadence', 'clocks', 'block', 'averages', 'profile'] : undefined} />
      <button type="button" className={`${primaryButtonClassName} mt-4 w-full`} onClick={() => displayRef.current?.close()}>Done</button>
    </dialog>
  );

  const pickerDialog = (
    <RideWorkoutPicker ref={attachPicker} open={pickerOpen} switching={!freeRiding} onClose={() => setPickerOpen(false)} onPick={startWorkout} />
  );

  const discardDialog = discardOpen ? (
    <DiscardRideDialog title={recovered?.recording.sessionTitle ?? recording.sessionTitle} onClose={() => setDiscardOpen(false)} onDiscard={discard} />
  ) : null;
  const syncNotice = active ? rideSyncNotice(syncState, checkpointFailed) : null;
  const discardNotice = onlineCopyKept && status === 'ready' ? 'The ride was discarded on this device, but its online copy couldn’t be removed. Discard it from your unsaved rides once you’re online.' : null;
  const checkpointWarning = checkpointFailed || syncNotice || discardNotice ? (
    <p role="alert" className="border-b border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] px-4 py-2 text-sm text-[var(--text)]">
      {syncNotice ?? discardNotice ?? 'TempoBuilder couldn’t keep the latest ride data on this device. Keep this tab open and save or download your ride at the end.'}
    </p>
  ) : null;

  const freeEntry = initialSessionId === null;
  const readyForFreeRide = freeEntry && status === 'ready' && !recovered;
  const freeInset = 'px-[calc((100%_-_var(--workspace-width))/2)]';
  const freeHeaderClassName = (edgeToEdge: boolean) => edgeToEdge ? `pt-5 pb-2 ${freeInset}` : 'py-5';
  // Edge to edge, a free ride insets its header and controls instead of the whole page, so the course can reach the sides.
  const frame = (stateLabel: string, rideControls: RideHeaderControls | null, body: ReactNode, label: string, fill = false, edgeToEdge = false) => (
    <div className={`flex min-h-dvh flex-col ${freeEntry && !edgeToEdge ? freeInset : ''} ${!freeEntry || active ? 'ride-mode' : ''} ${fill ? 'h-dvh overflow-hidden' : ''}`}>
      <header className={`flex items-center ${freeEntry ? freeHeaderClassName(edgeToEdge) : 'min-h-16 border-b border-[var(--border)] px-3 py-2 sm:px-5'}`}>
        <RideHeaderRow
          title={<>
            {backLink}
            <div className="min-w-0">
              <h1 className={freeEntry ? `${pageHeadingClassName} truncate` : 'truncate text-[15px] font-medium text-[var(--text)]'}>{frameTitle}</h1>
              {!readyForFreeRide ? <p className="truncate text-[12px] text-[var(--text-muted)]">{stateLabel}</p> : null}
            </div>
          </>}
          titleMinWidth={freeEntry ? 190 : 170}
          controls={[
            ...(active && trainerMenu ? [{ id: 'trainer' as const, node: trainerMenu }] : []),
            ...(active || (recovered && status === 'ready') ? [{ id: 'devices' as const, node: <RideDeviceStatusButton devices={devices} onOpen={openConnections} /> }] : []),
            ...(rideControls?.controls ?? []),
            ...(fullscreenButton ? [{ id: 'fullscreen' as const, node: fullscreenButton }] : []),
            ...(active || (status === 'ready' && !recovered) ? [{ id: 'shortcuts' as const, node: shortcutsButton }] : []),
          ]}
          collapsed={collapsedControls}
          onCollapse={setCollapsedControls}
          more={rideControls?.more}
        />
      </header>
      {checkpointWarning}
      <main id="ride" aria-label={label} className="flex min-h-0 flex-1 flex-col">{body}</main>
      {(active || (recovered && status === 'ready')) ? connectionsDialog : null}
      {active ? switchDialog : null}
      {active ? finishDialog : null}
      {active ? pickerDialog : null}
      {active ? displayDialog : null}
      {active || (status === 'ready' && !recovered) ? shortcutsDialog : null}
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
        <p role={checking ? 'status' : 'alert'}>{checking ? 'Checking for an unfinished ride…' : accessText}</p>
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
    const recoveredWhere = recovered.online ? 'kept online'
      : recovered.onlineSec === recovered.recording.timerSec ? 'saved on this device and online'
        : 'saved only on this device';
    const canResume = canChangeRecording && recovered.compatible && recovered.recording.status !== 'finished';
    return frame('Unfinished ride', null, (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-5 py-10">
        <div>
          <h2 className="text-[28px] font-medium tracking-[-0.02em] text-[var(--text)]">Unfinished ride found</h2>
          <p className="mt-2 text-[14px] text-[var(--text-secondary)]">Last checkpoint {new Date(recovered.savedAtMs).toLocaleString()}, {recoveredWhere}</p>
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
            {saveState.kind === 'idle' ? <p className="text-[var(--text-secondary)]">Your ride stays on this device until it’s saved to TempoBuilder. You can save or discard it later from Ride.</p> : null}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {saveButton}
            <button type="button" className={secondaryButtonClassName} onClick={() => downloadRideBackup(recording)}>Download backup</button>
            {saveState.kind === 'idle' || saveState.kind === 'failed' ? <Link href="/athlete" className={secondaryButtonClassName}>Back to Ride</Link> : null}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-8 gap-y-6 border-y border-[var(--border)] py-6 sm:grid-cols-4 xl:grid-cols-6">
          <Stat label="Ride time" value={formatClock(summary.timerSec)} />
          <Stat label="Avg power" value={<PowerValue watts={summary.averagePowerWatts} ftp={ftpWatts} />} unit="W" />
          <Stat label="Normalized" value={<PowerValue watts={summary.normalizedPowerWatts} ftp={ftpWatts} />} unit="W" />
          <Stat label="Work" value={display(summary.workKj)} unit="kJ" />
          <Stat label="TSS" value={display(summary.tss)} />
          <Stat label="IF" value={display(summary.intensityFactor, 2)} />
          <Stat label="Avg HR" value={display(summary.averageHeartRateBpm)} unit="bpm" />
          <Stat label="Max HR" value={display(summary.maxHeartRateBpm)} unit="bpm" />
          <Stat label="Max power" value={<PowerValue watts={summary.maxPowerWatts} ftp={ftpWatts} />} unit="W" />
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
                        <td className="py-2.5 pr-4 text-right text-[var(--text-secondary)]">{entry.averageTargetWatts !== null ? <><PowerValue watts={entry.averageTargetWatts} ftp={ftpWatts} />&nbsp;W</> : '--'}</td>
                        <td className="py-2.5 pr-4 text-right">{entry.averagePowerWatts !== null ? <><PowerValue watts={entry.averagePowerWatts} ftp={ftpWatts} />&nbsp;W</> : '--'}</td>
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
          <RideDeviceSetup {...deviceControls} onStart={start} startLabel="Start free ride" waitingForPower={waitingForPower} onStartAnyway={begin} />
          <div>
            <p className="max-w-2xl text-[14px] text-[var(--text-secondary)]">Ride as long as you like. Start a workout from the ride screen at any time, and go back to free riding when it ends. Everything is saved as one activity.</p>
            <fieldset className="mt-6">
              <legend className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">Trainer</legend>
              {/* The remembered setting is read on the client only. */}
              {hydrated ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label="Trainer mode" className="flex flex-wrap gap-2">
                    {TRAINER_CHOICES.map(({ id, label }) => {
                      const selected = id === freeTrainerMode;
                      return (
                        <button
                          key={id}
                          type="button"
                          className={`${getSegmentedChoiceClassName(selected, 'default', 'content')} !min-h-11 !px-3 !bg-transparent ${selected ? '!border-[var(--brand)] !text-[var(--text)] shadow-[inset_0_0_0_1px_var(--brand)]' : '!border-[var(--border)] control-hover:!bg-[var(--raised)]'}`}
                          aria-pressed={selected}
                          onClick={() => chooseFreeMode(id)}
                        >
                          {id === 'erg' ? 'ERG at a set power' : label}
                        </button>
                      );
                    })}
                  </div>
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
      </div>
    ), 'Ride setup');
  }

  if (status === 'ready') {
    const blockCount = plan.steps.filter((step) => step.kind !== 'pause' && step.durationSec > 0).length;
    const plannedTss = activeWorkout?.plannedTss ?? 0;
    return frame('Ready to ride', null, (
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
        <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-10">
          <RideDeviceSetup {...deviceControls} onStart={start} waitingForPower={waitingForPower} onStartAnyway={begin} />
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
      </div>
    ), 'Ride setup');
  }

  const threeSecond = threeSecondPower(recording, live);
  const liveFtp = status === 'paused' ? null : plan.ftpWatts;
  const zone = wattZone(threeSecond, liveFtp);
  const liveZone = zone ? getTempoZoneMeta(zone) : null;
  const livePower = <PowerValue watts={threeSecond} ftp={liveFtp} live />;
  const tone = complianceTone(threeSecond, targetWatts);
  const toneColor = TONE_VAR[tone];
  const delta = threeSecond !== null && targetWatts !== null ? threeSecond - targetWatts : null;
  const toneText = tone === 'on' ? 'On target' : tone === 'over' ? 'Above target' : 'Below target';
  // Watts when the trainer has a power target; otherwise the target resolved from the profile, else as written.
  const stepTarget = (watts: number | null, step: ExecutionStep | undefined) => watts !== null
    ? { value: String(watts), unit: 'W' }
    : step?.resolvedTarget ?? (step?.prescribedTarget ? { value: step.prescribedTarget, unit: null } : null);
  const shownTarget = currentStep && currentStep.controlMode !== 'free' ? stepTarget(targetWatts, steps[stepIndex]) : null;
  const cadenceHint = cadenceTargetHint(currentStep);
  const cadenceTarget = cadenceHint ? <span className="text-[12px] text-[var(--text-muted)]">{cadenceHint}</span> : null;
  // Only a %FTP target without FTP asks for FTP; other targets ride by their own numbers.
  const needsFtp = currentStep !== undefined && steps[stepIndex]?.missingReference === 'ftp';
  // Free riding straight after a workout ridden to its last block.
  const previousSegment = recording.segments.at(-2);
  const finishedWorkout = freeRiding && previousSegment?.kind === 'workout' ? workouts.get(previousSegment.sessionId) : undefined;
  const lastLapBefore = recordedLaps.filter((entry) => entry.startSec < segmentStartSec).at(-1);
  const lastStepIndex = finishedWorkout ? finishedWorkout.plan.steps.findLastIndex((step) => step.durationSec > 0) : -1;
  const workoutFinished = finishedWorkout !== undefined && lastLapBefore?.stepIndex === lastStepIndex;
  const appliedTrainer = devices.trainerControl.kind === 'applied' ? devices.trainerControl.command : null;
  const appliedErgWatts = status === 'running' && appliedTrainer?.mode === 'erg' ? appliedTrainer.watts : null;
  const ergOn = appliedErgWatts !== null;
  const shownTargetWatts = appliedErgWatts ?? targetWatts;
  const targetLabel = ergOn ? 'ERG target' : 'Workout target';
  const ergHintKey = `${commandStepIndex}-${appliedErgWatts}`;
  const trainerControlWarning = devices.trainer.dataStatus === 'silent' && status === 'running' ? (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 border-b border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] px-4 py-1.5 text-sm text-[var(--text)]">
      <p role="status">No trainer power received. The ride is still recording.</p>
      <button type="button" className={secondaryButtonClassName} onClick={manager.reconnectTrainer}>Reconnect trainer</button>
    </div>
  ) : devices.trainerControl.kind === 'failed' ? (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 border-b border-[var(--status-warning-border)] bg-[var(--status-warning-tint)] px-4 py-1.5 text-sm text-[var(--text)]">
      <p role="alert">Trainer control failed. The ride is still recording.</p>
      <button type="button" className={secondaryButtonClassName} onClick={manager.retryControl}>Retry trainer control</button>
    </div>
  ) : dismissedErgHint !== ergHintKey && devices.trainer.dataStatus === 'live' && ergEnabled && appliedErgWatts !== null
    && appliedErgWatts === targetWatts && !currentStep?.controlMode && currentStep?.kind !== 'pause'
    && currentStep?.startWatts === currentStep?.endWatts ? (
      <ErgHint key={ergHintKey} manager={manager} watts={appliedErgWatts} onDismiss={() => setDismissedErgHint(ergHintKey)} />
    ) : null;
  const stepTime = currentStep
    ? currentStep.durationSec - stepElapsedSec
    : timerSec - (recordedLaps.at(-1)?.startSec ?? 0);
  const stepProgress = currentStep && currentStep.durationSec > 0 ? stepElapsedSec / currentStep.durationSec : 0;
  const nextStep = plan.steps[stepIndex + 1];
  const nextTarget = targetWattsAt(nextStep, 0, recording.biasPct);
  const nextRamp = nextStep && nextStep.controlMode !== 'free' ? stepWattsText(nextStep, recording.biasPct) : null;
  const nextShownTarget = nextStep && nextStep.controlMode !== 'free'
    ? nextRamp?.includes('→') ? { value: nextRamp, unit: 'W' } : stepTarget(nextTarget, steps[stepIndex + 1]) : null;
  const formatBlockTarget = (target: typeof shownTarget) => target ? [target.value, target.unit].filter(Boolean).join('\u00a0') : null;
  const nextTargetText = nextShownTarget ? ` – ${formatBlockTarget(nextShownTarget)}` : null;
  const upcoming = steps[stepIndex + 1];
  const nextName = nextTarget !== null && upcoming?.name
    ? `${upcoming.name}${upcoming.rep ? ` – Rep ${upcoming.rep.index} of ${upcoming.rep.count}` : ''}`
    : stepLabel(stepIndex + 1);
  const nextPower = nextTarget !== null && nextShownTarget && !nextRamp?.includes('→')
    ? <>, <PowerValue watts={nextTarget} ftp={plan.ftpWatts} /> W</> : nextTargetText;
  const remainingSec = Math.max(0, plan.totalSec - positionSec);
  const deviation = delta !== null && targetWatts ? Math.max(-1, Math.min(1, delta / Math.max(20, targetWatts * 0.25))) : null;
  const intervalColor = currentStep && currentStep.kind !== 'pause'
    ? intensityColor(stepIntensityZone(currentStep, plan.ftpWatts, recording.biasPct)) : 'var(--text-muted)';
  const hasPowerTargets = planHasPowerTargets(plan);
  const ftpPercent = threeSecond !== null && plan.ftpWatts ? Math.round((threeSecond / plan.ftpWatts) * 100) : null;
  const biasText = `${recording.biasPct > 0 ? '+' : recording.biasPct < 0 ? '−' : ''}${Math.abs(recording.biasPct)}%`;


  // In the free ride straight after a workout, Previous goes back into that workout's last block.
  const canGoBack = freeRiding
    ? previousSegment?.kind === 'workout' && (workouts.get(previousSegment.sessionId)?.plan.steps.some((step) => step.durationSec > 0) ?? false)
    : plan.steps.slice(0, Math.min(stepIndex, plan.steps.length)).some((step) => step.durationSec > 0);
  const freeRideDetail = status === 'paused' ? 'Trainer target paused'
    : appliedTrainer?.mode === 'erg' ? `ERG at ${appliedTrainer.watts} W`
      : appliedTrainer?.mode === 'slope' ? `Incline ${appliedTrainer.gradePercent.toFixed(1)}%`
        : freeTrainerMode === 'free' ? 'Free ride' : `Requested: ${freeTrainerMode === 'erg' ? `ERG at ${powerLabel}` : `incline ${gradeLabel}`}`;
  const freeRideHint = appliedTrainer?.mode === 'erg' ? 'Shift gears or adjust your cadence to ride comfortably at the trainer target.'
    : appliedTrainer?.mode === 'slope' ? 'Shift gears to change your effort on the simulated slope.'
      : freeTrainerMode === 'free' ? 'Set the effort with your gears and cadence.' : null;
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
      className={`inline-flex h-11 items-center gap-2 rounded-lg border px-3 max-[375px]:gap-1 max-[375px]:px-1 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${buttonFocusClassName} ${ergOn ? 'border-[var(--brand)] text-[var(--text)]' : 'border-[var(--border-strong)] text-[var(--text-secondary)] enabled:hover:bg-[var(--raised)] enabled:hover:text-[var(--text)]'}`}
      onClick={toggleErgOrMode}
      disabled={!devices.ergAvailable}
      aria-pressed={ergEnabled}
      aria-keyshortcuts="E"
      title={devices.ergAvailable ? 'Toggle ERG preference (E)' : CONNECT_TRAINER}
    >
      <span aria-hidden="true" className={`size-2 rounded-full ${ergOn ? 'bg-[var(--brand)]' : 'bg-[var(--border-strong)]'}`} />
      ERG {ergOn ? 'on' : ergEnabled ? 'requested' : 'off'}
    </button>
  );

  // One recording, many segments: free ride offers a workout; a workout can end and the ride carry on free.
  const workoutButton = freeRiding ? (
    <button type="button" className={`${secondaryButtonClassName} !h-10 gap-2`} aria-haspopup="dialog" onClick={openPicker}>
      <Play aria-hidden="true" size={16} strokeWidth={1.8} />Start workout
    </button>
  ) : (
    <button type="button" className={`${secondaryButtonClassName} !h-11 gap-2`} onClick={endWorkout} title="End this workout and keep riding free">
      <SkipForward aria-hidden="true" size={16} strokeWidth={1.8} />End workout
    </button>
  );
  const switchButton = (
    <button type="button" className={`${secondaryButtonClassName} !h-11`} aria-haspopup="dialog" onClick={openPicker} title="Pick another workout to ride instead">Switch</button>
  );
  const trainerControls = freeRiding ? null : (
    <div role="group" aria-label="Trainer control" className="flex items-center gap-2">
      {ergButton}
      {workoutStepper}
    </div>
  );
  const pauseButton = (size: string) => (
    <button type="button" className={`${primaryButtonClassName} gap-2 ${size}`} onClick={togglePause} aria-keyshortcuts="Space" title={`${status === 'paused' ? 'Resume' : 'Pause'} (Space)`}>
      {status === 'paused' ? <Play aria-hidden="true" size={16} strokeWidth={1.8} /> : <Pause aria-hidden="true" size={16} strokeWidth={1.8} />}
      {status === 'paused' ? 'Resume' : 'Pause'}
    </button>
  );
  const finishButton = (
    <button type="button" className={`${secondaryButtonClassName} !h-11 justify-self-end gap-2 !border-transparent`} aria-haspopup="dialog" onClick={openFinish}>
      <Square aria-hidden="true" size={14} strokeWidth={1.8} />Finish
    </button>
  );
  const controls = (
    <footer className="sticky bottom-0 z-10 mt-auto grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-[var(--border)] bg-[var(--background)] py-2">
      {trainerControls ?? <span />}
      {pauseButton('!h-12 min-w-40 !text-base')}
      {finishButton}
    </footer>
  );

  const avgValue = (value: number | null | undefined, unitText: string, color?: string) => (
    <span className="inline-flex items-baseline gap-1">
      <span className="ride-numeral !leading-none text-xl sm:text-[1.75rem]" style={{ color: value == null ? undefined : color }}>{unitText === 'W' ? <PowerValue watts={value} ftp={plan.ftpWatts} /> : display(value)}</span>
      {value != null ? <span className="text-[12px] text-[var(--text-muted)]">{unitText}</span> : null}
    </span>
  );
  const nowValue = (value: number | null, unitText: string, size: string, color?: string) => (
    <span className="inline-flex items-baseline gap-1.5">
      <span className={`ride-numeral !leading-none ${size}`} style={{ color: value === null ? undefined : color }}>{unitText === 'W' ? livePower : display(value)}</span>
      {value !== null ? <span className="text-sm text-[var(--text-muted)]">{unitText}</span> : null}
    </span>
  );

  const rideClocks = (
    <dl aria-label="Time" className="flex shrink-0 items-end gap-5">
      {show.clocks && <RideClock label="Elapsed" value={formatClock(timerSec)} />}
      {show.clocks && remainingSec > 0 ? <RideClock label="Workout left" value={formatClock(remainingSec)} /> : null}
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
    obscured: shortcutsOpen || displayOpen || connectionsOpen || sheetOpen || discardOpen || finishOpen || pickerOpen || openMenu === 'more' || pendingSwitch !== null,
    reading: live,
    threeSecondPowerWatts: threeSecond,
    ftpWatts: plan.ftpWatts,
    showHeart: show.heart,
    showCadence: show.cadence,
    targetWatts: shownTargetWatts,
    ergOn,
    tone,
    workout: currentStep ? {
      number: stepIndex + 1,
      count: plan.steps.length,
      label: stepLabel(stepIndex),
      leftSec: stepTime,
      progress: stepProgress,
      color: intervalColor,
      target: shownTarget ? shownTargetWatts ?? formatBlockTarget(shownTarget) : null,
      next: nextStep ? {
        label: nextName,
        durationSec: nextStep.durationSec,
        target: nextShownTarget && !nextRamp?.includes('→') && nextTarget !== null
          ? nextTarget : formatBlockTarget(nextShownTarget),
      } : null,
    } : null,
    course: {
      id: recording.course?.id ?? courseChoice,
      revision: recording.course?.revision,
      distanceM: recording.distanceMeters,
      speedMps: recording.course?.speedMps ?? recording.samples.at(-1)?.spd ?? 0,
      riderKg: recording.course?.riderKg ?? null,
      atMs: status === 'running' ? recording.lastTickAtMs : null,
    },
  };
  const entertainmentStage = (courseProfile?: ReactNode) => entertainmentMode ? (
    <EntertainmentStage
      mode={entertainmentMode}
      ride={entertainmentRide}
      inbox={youTubeInbox}
      trackActivity={trackActivity}
      courseProfile={courseProfile}
      onClose={() => setEntertainment('off')}
    />
  ) : null;
  const viewMenu = (
    <EntertainmentMenu
      value={entertainmentMode ?? 'off'}
      phone={isPhone}
      open={openMenu === 'view' && !collapsedControls.includes('view')}
      onOpenChange={open => setOpenMenu(open ? 'view' : null)}
      onChoose={requestEntertainment}
    />
  );
  const deviationMeter = deviation !== null ? (
    <div className="ride-meter relative h-1.5 bg-[var(--raised)]" role="meter" aria-label="Power versus target" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(deviation * 100)} aria-valuetext={delta ? `${Math.abs(delta)} watts ${delta > 0 ? 'above' : 'below'} target` : toneText}>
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
      {targetLabel}{' '}
      <span className="ride-numeral text-xl !text-[var(--text-secondary)]">{shownTargetWatts !== null ? <PowerValue watts={shownTargetWatts} ftp={plan.ftpWatts} /> : shownTarget.value}</span>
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
      <button type="button" className={`${secondaryButtonClassName} shrink-0`} onClick={finish}>Finish and save</button>
    </div>
  ) : null;

  if (isPhone) {
    const closeSheet = () => phoneSheetRef.current?.close();
    const sheetMetric = (label: string, value: string, unitText?: string, color?: string) => (
      <div className="min-w-0">
        <dt className="truncate text-[12px] text-[var(--text-secondary)]">{label}</dt>
        <dd className="mt-1 flex items-baseline gap-1"><span className="ride-numeral text-xl" style={{ color }}>{unitText === 'W' && value !== '--' ? <PowerValue watts={Number(value)} ftp={plan.ftpWatts} /> : value}</span>{unitText && value !== '--' ? <span className="text-[12px] text-[var(--text-muted)]">{unitText}</span> : null}</dd>
      </div>
    );
    const phoneAvg = (label: string, power: number | null | undefined, heartRate: number | null | undefined) => (
      <div className="min-w-0">
        <p className="text-[12px] text-[var(--text-secondary)]">{label}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
          <span className="inline-flex items-baseline gap-1"><span className="ride-numeral text-2xl"><PowerValue watts={power} ftp={plan.ftpWatts} /></span>{power != null ? <span className="text-[12px] text-[var(--text-muted)]">W</span> : null}</span>
          <span className="inline-flex items-baseline gap-1"><span className="ride-numeral text-2xl">{display(heartRate)}</span>{heartRate != null ? <span className="text-[12px] text-[var(--text-muted)]">bpm</span> : null}</span>
        </p>
      </div>
    );
    const nextText = currentStep
      ? nextStep ? <>next: {nextName}{nextPower}</> : 'free ride next'
      : freeRideDetail;

    return (
      <div className="ride-mode flex h-dvh flex-col overflow-hidden">
        <header className="shrink-0 border-b border-[var(--border)] px-2 py-1.5">
          <RideHeaderRow
            title={<>
              {backLink}
              <div className="min-w-0">
                <h1 className="truncate text-[15px] font-medium text-[var(--text)]">{sessionTitle}</h1>
                <p className="text-[12px] text-[var(--text-muted)]">{status === 'paused' ? 'Paused' : 'Riding'}</p>
              </div>
            </>}
            titleMinWidth={120}
            controls={[
              { id: 'trainer', node: freeRiding ? trainerMenu : ergButton },
              { id: 'devices', node: <RideDeviceStatusButton devices={devices} onOpen={openConnections} compact /> },
              { id: 'view', node: viewMenu },
              ...(fullscreenButton ? [{ id: 'fullscreen' as const, node: fullscreenButton }] : []),
              { id: 'shortcuts', node: shortcutsButton },
            ]}
            collapsed={collapsedControls}
            onCollapse={setCollapsedControls}
            alwaysMore
            more={(
              <button type="button" className={rideMoreButtonClassName} aria-label="More controls and data" aria-haspopup="dialog" onClick={openSheet}>
                <RideMoreIcon />
              </button>
            )}
          />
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
        {trainerControlWarning}
        <StayAwakeHint state={stayAwake} className="shrink-0 border-b border-[var(--border)] px-4 py-1.5" />

        <main id="ride" aria-label="Ride" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
          <section aria-label="Current block" className={`shrink-0 pt-3 ${entertainmentOn ? '[@media(max-height:760px)]:order-last' : ''}`}>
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
            {show.clocks && <dl aria-label="Time" className="mt-2 flex items-baseline justify-between gap-3 text-[12px] text-[var(--text-secondary)]">
              <div className="flex items-baseline gap-1.5"><dt>Elapsed</dt><dd className="ride-numeral !leading-none text-lg">{formatClock(timerSec)}</dd></div>
              {remainingSec > 0 ? <div className="flex items-baseline gap-1.5"><dt>Workout left</dt><dd className="ride-numeral !leading-none text-lg">{formatClock(remainingSec)}</dd></div> : null}
            </dl>}
          </section>

          <section aria-label="Ride metrics" className="shrink-0">
            <div className="pt-3">
              <div className="flex items-baseline justify-between gap-3 text-[12px] text-[var(--text-secondary)]">
                <span>3 s power</span>
                {shownTarget ? (
                  <span>
                    {targetLabel}{' '}
                    <span className="ride-numeral text-xl !text-[var(--text-secondary)]">{shownTargetWatts !== null ? <PowerValue watts={shownTargetWatts} ftp={plan.ftpWatts} /> : shownTarget.value}</span>
                    {shownTarget.unit ? <span className="ml-0.5 text-[var(--text-muted)]">{shownTarget.unit}</span> : null}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 flex items-baseline gap-1.5">
                <span className={`ride-numeral !leading-none ${entertainmentOn ? 'text-[3.75rem]' : 'text-[4.5rem]'}`}>{livePower}</span>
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

            {(show.heart || show.cadence) && (
              <dl className="mt-3 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-3">
                {show.heart && <div><dt className="text-xs text-[var(--text-secondary)]">Heart rate</dt><dd>{nowValue(live.heartRateBpm, 'bpm', entertainmentOn ? 'text-[2.5rem]' : 'text-4xl')}</dd></div>}
                {show.cadence && <div><dt className="text-xs text-[var(--text-secondary)]">Cadence</dt><dd>{nowValue(live.cadenceRpm, 'rpm', 'text-4xl')} {cadenceTarget}</dd></div>}
              </dl>
            )}
            {!entertainmentOn && (show.block || show.averages) && (
              <div className="mt-3 grid grid-cols-2 gap-4 border-t border-[var(--border)] pt-3">
                {show.block && phoneAvg(currentStep ? 'Block avg' : 'Free ride avg', lap?.averagePowerWatts, lap?.averageHeartRateBpm)}
                {show.averages && phoneAvg(`${totalLabel} avg`, workout.averagePowerWatts, workout.averageHeartRateBpm)}
              </div>
            )}
          </section>

          {entertainmentOn ? (
            <div className="-mx-4 flex min-h-[240px] flex-1 flex-col px-2 pb-1 pt-2 [@media(max-height:760px)]:order-first">{entertainmentStage()}</div>
          ) : show.profile && (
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
          <button type="button" className={`${primaryButtonClassName} ml-auto !h-12 min-w-32 gap-2`} onClick={togglePause}>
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

          {collapsedControls.includes('trainer') ? (
            <div className="mt-4 border-t border-[var(--border)] pt-4">
              {freeRiding ? <SheetChoices label="Trainer mode" choices={TRAINER_CHOICES} value={freeTrainerMode} onChoose={chooseFreeMode} /> : ergButton}
            </div>
          ) : null}
          {collapsedControls.includes('view') ? (
            <div className="mt-4 border-t border-[var(--border)] pt-4">
              <SheetChoices label="View" choices={PHONE_VIEW_CHOICES} value={entertainmentMode ?? 'off'} onChoose={(choice) => { closeSheet(); requestEntertainment(choice); }} />
            </div>
          ) : null}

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

          <div className="mt-4 border-t border-[var(--border)] pt-4">
            <RideDisplay settings={settings} visible={entertainmentOn ? ['heart', 'cadence', 'clocks'] : ['heart', 'cadence', 'clocks', 'block', 'averages', 'profile']} />
          </div>
          <section aria-labelledby="ride-sheet-data" className="mt-4 border-t border-[var(--border)] pt-4">
            <h3 id="ride-sheet-data" className="text-sm font-medium">All data</h3>
            <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-4">
              {sheetMetric('% FTP now', display(ftpPercent), '%')}
              {sheetMetric('Normalized', display(workout.normalizedPowerWatts), 'W')}
              {sheetMetric('Max power', display(workout.maxPowerWatts), 'W')}
              {sheetMetric('Block cadence', display(lap?.averageCadenceRpm), 'rpm')}
              {sheetMetric('Avg cadence', display(workout.averageCadenceRpm), 'rpm')}
              {sheetMetric('Max HR', display(workout.maxHeartRateBpm), 'bpm')}
              {sheetMetric('Work', display(workout.workKj), 'kJ')}
              {sheetMetric('TSS', display(workout.tss))}
              {sheetMetric('IF', display(workout.intensityFactor, 2))}
              {sheetMetric('Distance', workout.distanceMeters > 0 ? formatDistance(workout.distanceMeters) : '--')}
              {sheetMetric('Elapsed', formatClock(timerSec))}
              {sheetMetric('Workout left', formatClock(remainingSec))}
            </dl>
          </section>

          <div className="mt-5 flex flex-col gap-2 border-t border-[var(--border)] pt-4">
            <RideDeviceStatusButton devices={devices} onOpen={() => { closeSheet(); openConnections(); }} />
            {fullscreenButton && collapsedControls.includes('fullscreen') ? <button type="button" className={`${secondaryButtonClassName} !h-11`} onClick={() => { closeSheet(); toggleFullscreen(); }}>{fullscreen ? 'Exit full screen' : 'Full screen'}</button> : null}
            {collapsedControls.includes('shortcuts') ? <button type="button" className={`${secondaryButtonClassName} !h-11`} aria-haspopup="dialog" onClick={() => { closeSheet(); openShortcuts(); }}>Keyboard shortcuts</button> : null}
          </div>
        </dialog>
        {connectionsDialog}
        {switchDialog}
        {finishDialog}
        {pickerDialog}
        {shortcutsDialog}
        {discardDialog}
      </div>
    );
  }

  const desktopControls: RideHeaderControls = {
    controls: [
      { id: 'view', node: viewMenu },
      { id: 'display', node: <button type="button" className={`${secondaryButtonClassName} !h-11`} aria-haspopup="dialog" onClick={openDisplay}>Display</button> },
      ...(freeRiding ? [] : [{ id: 'switch' as const, node: switchButton }]),
      { id: 'workout', node: workoutButton },
    ],
    more: (
      <RideMoreMenu
        buttonRef={moreButtonRef}
        open={openMenu === 'more' || (openMenu === 'view' && collapsedControls.includes('view'))}
        onOpenChange={open => setOpenMenu(open ? 'more' : null)}
        collapsed={collapsedControls}
        trainer={{ value: freeTrainerMode, choices: TRAINER_CHOICES, onChoose: chooseFreeMode }}
        view={{ value: entertainmentMode ?? 'off', onChoose: requestEntertainment }}
        devices={devices}
        onDevices={openConnections}
        onDisplay={openDisplay}
        freeRiding={freeRiding}
        onPickWorkout={openPicker}
        onEndWorkout={endWorkout}
        fullscreen={fullscreen}
        onFullscreen={toggleFullscreen}
        onShortcuts={openShortcuts}
      />
    ),
  };
  const banners = (
    <>
      {trainerControlWarning}
      <StayAwakeHint state={stayAwake} className="border-b border-[var(--border)] px-5 py-2 sm:px-7" />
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
    const blockTitle = (detail: ReactNode) => (
      <>
        <h2 className="truncate text-base font-medium text-[var(--text)]">{stepLabel(stepIndex)}</h2>
        <p className="truncate text-[13px] text-[var(--text-secondary)]">
          {currentStep ? `Block ${stepIndex + 1} of ${plan.steps.length}` : detail}
          {currentStep ? <span className="data">{nextStep ? <> – next {nextName}{nextPower}</> : ' – free ride next'}</span> : null}
        </p>
      </>
    );
    const blockNavigation = (labelClassName: string) => (
      <div role="group" aria-label="Block navigation" className="flex shrink-0 items-center gap-2">
        <button type="button" className={`${secondaryButtonClassName} !h-11 gap-2`} onClick={goBack} disabled={!canGoBack} aria-keyshortcuts="B" title="Go back to the previous block (B)">
          <SkipBack aria-hidden="true" size={15} strokeWidth={1.7} /><span className={labelClassName}>Previous</span>
        </button>
        <button type="button" className={`${secondaryButtonClassName} !h-11 gap-2`} onClick={skip} disabled={!currentStep} aria-keyshortcuts="N" title="Skip to the next block (N)">
          <span className={labelClassName}>Skip block</span><SkipForward aria-hidden="true" size={15} strokeWidth={1.7} />
        </button>
      </div>
    );
    const profileChart = (className: string) => (
      <WorkoutProfileChart plan={chartPlan} positionSec={positionSec} buckets={buckets} domainSec={domainSec} heartRateMaxBpm={heartRateMaxBpm} activeStepIndex={currentStep ? stepIndex : null} biasPct={recording.biasPct} className={className} />
    );
    const profileLabel = timeline ? 'Ride profile' : 'Workout profile';

    // The course fills everything below one row of controls; the profile floats over it like the other readings.
    if (entertainmentMode === 'course') {
      return frame(stateLabel, desktopControls, (
        <>
          {banners}
          <section aria-label="Current block" className={`@container shrink-0 ${freeEntry ? freeInset : 'px-3 sm:px-5'}`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 @min-[72rem]:flex-nowrap @min-[72rem]:gap-x-5">
              <div className="min-w-32 flex-1 basis-40 @min-[72rem]:max-w-max @min-[72rem]:basis-auto">{blockTitle(noTrainerNote ?? freeRideDetail)}</div>
              <div className="shrink-0">{freeRiding ? freeStepper : trainerControls}</div>
              <div className="ml-auto shrink-0">{rideClocks}</div>
              <div className="ml-auto flex shrink-0 items-center gap-2 @min-[72rem]:ml-0">
                {freeRiding ? null : blockNavigation('sr-only @min-[88rem]:not-sr-only')}
                {pauseButton('!h-11 min-w-28')}
                {finishButton}
              </div>
            </div>
          </section>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className={`h-full ${show.profile ? 'min-h-[400px]' : 'min-h-[336px]'}`}>
              {entertainmentStage(show.profile ? (
                <section aria-label={profileLabel}>{profileChart('mb-5 h-16 [@media(min-height:760px)]:h-24')}</section>
              ) : null)}
            </div>
          </div>
        </>
      ), 'Ride', true, true);
    }

    const powerRail = (
      <div className="flex min-w-0 flex-col justify-center-safe gap-4 overflow-y-auto">
        <div className="space-y-2">
          <p className={railLabel}>Power</p>
          {nowValue(threeSecond, 'W', 'text-[2.75rem] xl:text-[3.25rem]')}
          {targetText ? <p>{targetText}</p> : null}
          {deviationMeter}
          {toneLine}
        </div>
        {show.block && <div className={railCard}><p className={`${railLabel} mb-1.5`}>{currentStep ? 'Block avg' : 'Free ride avg'}</p>{avgValue(lap?.averagePowerWatts, 'W')}</div>}
        {show.averages && <div className={railCard}><p className={`${railLabel} mb-1.5`}>{totalLabel} avg</p>{avgValue(workout.averagePowerWatts, 'W')}</div>}
      </div>
    );
    const bodyRail = (
      <div className="flex min-w-0 flex-col justify-center-safe gap-4 overflow-y-auto">
        {show.heart && <div><p className={`${railLabel} mb-1.5`}>Heart rate</p>{nowValue(live.heartRateBpm, 'bpm', 'text-[2.5rem] xl:text-[3rem]')}</div>}
        {show.cadence && <div className={railCard}><p className={`${railLabel} mb-1.5`}>Cadence</p>{nowValue(live.cadenceRpm, 'rpm', 'text-[2.5rem] xl:text-[3rem]')}{cadenceTarget ? <p className="mt-1">{cadenceTarget}</p> : null}</div>}
        {show.block && <div className={railCard}><p className={`${railLabel} mb-1.5`}>{currentStep ? 'Block avg HR' : 'Avg HR'}</p>{avgValue(lap?.averageHeartRateBpm, 'bpm')}</div>}
      </div>
    );
    return frame(stateLabel, desktopControls, (
      <>
        {banners}
        <div className={`flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto py-2 ${freeEntry ? '' : 'px-4 sm:px-6'}`}>
          <section aria-label="Current block" className="shrink-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="min-w-0 flex-1 basis-40">{blockTitle(freeRideDetail)}</div>
              {rideClocks}
              {freeRiding ? (
                <div className="flex flex-wrap items-center gap-2">
                  {freeStepper}
                  <p className="text-[13px] text-[var(--text-muted)]">{noTrainerNote ?? freeRideHint}</p>
                </div>
              ) : (
                <div className="md:border-l md:border-[var(--border)] md:pl-6">{blockNavigation('')}</div>
              )}
            </div>
            {currentStep ? <ProgressBar value={stepProgress} label="Block progress" color={intervalColor} className="h-1" /> : null}
          </section>

          <section aria-label="Ride metrics" className="flex shrink-0 flex-wrap items-end gap-x-8 gap-y-2 lg:hidden">
            <div className="flex items-baseline gap-3">{nowValue(threeSecond, 'W', 'text-[2.25rem]')}{targetText}</div>
            {show.heart && nowValue(live.heartRateBpm, 'bpm', 'text-[1.75rem]')}
            {show.cadence && nowValue(live.cadenceRpm, 'rpm', 'text-[1.75rem]')}
          </section>

          <div className="grid min-h-[220px] flex-1 gap-4 lg:grid-cols-[9.5rem_minmax(0,1fr)_8rem] xl:grid-cols-[10rem_minmax(0,1fr)_8.5rem]">
            <section aria-label="Power" className="hidden min-h-0 lg:flex">{powerRail}</section>
            <div className="min-h-0 min-w-0">{entertainmentStage()}</div>
            <section aria-label="Heart rate and cadence" className="hidden min-h-0 lg:flex">{bodyRail}</section>
          </div>

          {show.profile && <section aria-label={profileLabel} className="shrink-0 pt-3">{profileChart('mb-5 h-24 xl:h-28')}</section>}
        </div>
        <div className={freeEntry ? '' : 'px-4 sm:px-6'}>{controls}</div>
      </>
    ), 'Ride', true);
  }

  const stat = (label: string, value: number | null | undefined, suffix: string) => (
    <div>
      <dt className="text-xs text-[var(--text-secondary)]">{label}</dt>
      <dd className="data mt-1 text-lg font-medium">
        {suffix === 'W' ? <PowerValue watts={value} ftp={plan.ftpWatts} /> : display(value)}
        {value != null && <span className="ml-1 text-xs text-[var(--text-secondary)]">{suffix}</span>}
      </dd>
    </div>
  );
  const row = 'flex flex-wrap items-center gap-x-8 gap-y-2 border-t border-[var(--border)] py-3';
  const caption = 'text-xs font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]';
  const secondarySize = 'text-[clamp(2.25rem,4.5vw,4.5rem)]';
  return frame(stateLabel, desktopControls, (
    <>
      {banners}
      <div className={`flex w-full flex-1 flex-col ${freeEntry ? '' : 'px-4 sm:px-6 xl:px-10'}`}>
        <section aria-label="Live readings" className={`grid grid-cols-[1fr_1.55fr_1fr] items-center gap-2 py-4 text-center [@media(min-height:850px)]:py-7 ${show.profile ? '' : 'flex-1'}`}>
          <div>
            {show.heart && <><p className={caption}>Heart rate</p>{nowValue(live.heartRateBpm, 'bpm', secondarySize)}</>}
          </div>
          <div>
            <h2 className={`${caption} flex flex-wrap gap-x-2`}><span>{stateLabel === 'Paused' ? 'Paused' : 'Live power (3 s)'}</span>{liveZone && <span style={{ color: liveZone.solid }}>{liveZone.label}</span>}</h2>
            <p className="my-1 flex items-baseline justify-center gap-2">
              <span className="ride-numeral !font-semibold !leading-none text-[clamp(4rem,min(9vw,14vh),8rem)]" style={{ color: liveZone?.solid }}>{display(threeSecond)}</span>
              {threeSecond !== null && <span className="text-xl text-[var(--text-secondary)]">W</span>}
            </p>
            {deviation !== null && <div className="mx-auto my-2 max-w-72">{deviationMeter}</div>}
            <div className="flex flex-wrap items-baseline justify-center gap-x-3">
              {targetText}
              {show.ftp && ftpPercent !== null && <span className="data text-sm text-[var(--text-secondary)]">{ftpPercent}% FTP</span>}
              {toneLine}
            </div>
            {threeSecond === null && <p className="text-sm text-[var(--text-secondary)]">
              {needsFtp ? <>Ride by feel. <Link href={PROFILE_FTP_HREF} className="underline">Add FTP in Profile</Link> to see watts.</> : devices.trainer.status === 'connected' ? 'Waiting for power' : 'No power source connected'}
            </p>}
          </div>
          <div>
            {show.cadence && <><p className={caption}>Cadence</p>{nowValue(live.cadenceRpm, 'rpm', secondarySize)}<div>{cadenceTarget}</div></>}
          </div>
        </section>
        <section aria-label="Current block" className="border-y border-[var(--border-strong)] bg-[var(--surface)] px-4 xl:px-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
            <div>
              <h2 className={caption}>{currentStep ? 'Block left' : 'Free ride'}</h2>
              <p className="ride-numeral !leading-none text-[clamp(2.25rem,4vw,4rem)] !text-[var(--brand)]">{formatClock(stepTime)}</p>
            </div>
            <div className="min-w-0 flex-1 basis-56">
              {currentStep ? (
                <>
                  <p className="break-words text-lg font-medium">{stepLabel(stepIndex)} <span className="ml-1 text-sm font-normal text-[var(--text-secondary)]">{stepIndex + 1} of {plan.steps.length}, {shortDuration(currentStep.durationSec)}</span></p>
                  <ProgressBar value={stepProgress} label="Block progress" className="my-2 h-1.5" />
                  <p className="break-words text-sm text-[var(--text-secondary)]">Next　{nextStep ? <>
                    {nextName}, {shortDuration(nextStep.durationSec)}
                    {nextPower ?? (nextStep.controlMode === 'free' ? '' : `, Z${nextStep.zone}`)}
                  </> : 'Free ride'}</p>
                </>
              ) : (
                <>
                  {freeStepper}
                  {freeRideHint ? <p className="mt-1 text-sm text-[var(--text-secondary)]">{freeRideHint}</p> : null}
                  {noTrainerNote && <p className="text-sm text-[var(--text-secondary)]">{noTrainerNote}</p>}
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={`flex min-h-11 items-center gap-1 px-2 text-sm text-[var(--brand)] ${buttonFocusClassName}`} aria-expanded={show.block} onClick={() => settings.toggle('block')}>
                {currentStep ? 'Block stats' : 'Free ride stats'}{show.block ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </button>
              {(!freeRiding || canGoBack) && <div role="group" aria-label="Block navigation" className="flex gap-2">
                <button type="button" className={`${secondaryButtonClassName} !h-11 gap-1`} onClick={goBack} disabled={!canGoBack} aria-keyshortcuts="B">
                  <SkipBack aria-hidden="true" size={16} />Previous
                </button>
                {currentStep && <button type="button" className={`${secondaryButtonClassName} !h-11 gap-1`} onClick={skip} aria-keyshortcuts="N">
                  Skip block<SkipForward aria-hidden="true" size={16} />
                </button>}
              </div>}
            </div>
          </div>
          {show.block && <dl aria-label="Block stats" className={row}>
            {stat('Avg power', lap?.averagePowerWatts, 'W')}
            {stat('Avg heart rate', lap?.averageHeartRateBpm, 'bpm')}
            {stat('Avg cadence', lap?.averageCadenceRpm, 'rpm')}
            <div><dt className="text-xs text-[var(--text-secondary)]">Block elapsed</dt><dd className="data mt-1 text-lg">{formatClock(currentStep ? stepElapsedSec : stepTime)}</dd></div>
          </dl>}
        </section>
        {show.clocks && <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3 text-sm text-[var(--text-secondary)]">
          <span>Elapsed　<b className="data text-[var(--text)]">{formatClock(timerSec)}</b> {rideParts}</span>
          {!freeRiding && <>
            <div className="min-w-20 flex-1"><ProgressBar value={plan.totalSec > 0 ? positionSec / plan.totalSec : 1} label="Workout progress" className="h-1" /></div>
            <span>Workout left　<b className="data text-[var(--text)]">{formatClock(remainingSec)}</b> / {formatClock(plan.totalSec)}</span>
          </>}
        </div>}
        {(show.averages || show.advanced) && <section aria-label="Ride statistics" className={row}>
          <h2 className={caption}>Ride</h2>
          <dl className="flex flex-wrap gap-x-7 gap-y-2">
            {show.averages && <>
              {stat('Avg power', workout.averagePowerWatts, 'W')}
              {stat('Avg heart rate', workout.averageHeartRateBpm, 'bpm')}
              {stat('Avg cadence', workout.averageCadenceRpm, 'rpm')}
            </>}
            {show.advanced && <>
              {stat('Normalized', workout.normalizedPowerWatts, 'W')}
              {stat('TSS', workout.tss, '')}
              {stat('Work', workout.workKj, 'kJ')}
              {stat('Max power', workout.maxPowerWatts, 'W')}
            </>}
          </dl>
        </section>}
        {show.profile && <section aria-label={timeline ? 'Ride profile' : 'Workout profile'} className="flex flex-1 flex-col pb-2 pt-3">
          <WorkoutProfileChart plan={chartPlan} positionSec={positionSec} buckets={buckets} domainSec={domainSec} heartRateMaxBpm={heartRateMaxBpm} activeStepIndex={currentStep ? stepIndex : null} biasPct={recording.biasPct} className="mb-6 min-h-28 flex-1" />
        </section>}
        {controls}
      </div>
    </>
  ), 'Ride');
}

function threeSecondPower(recording: RideRecording, live: RideReading): number | null {
  const values = recording.samples.slice(-3).map((sample) => sample.p).filter((value): value is number => value !== null);
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : live.powerWatts;
}
