import {
  encodeControlPointResponse,
  encodeStatusIndoorBikeSimulation,
  encodeStatusStoppedOrPaused,
  encodeStatusTargetPower,
  encodeStatusTargetResistance,
  FTMS_OP,
  FTMS_RESULT,
  FTMS_STATUS,
  toHex,
  type FtmsResult,
  type ResistanceRange,
} from './encoders.ts';

/** What the trainer is doing as the Control Point left it. */
export type TrainerMode =
  | { kind: 'free' }
  | { kind: 'erg'; watts: number }
  | { kind: 'resistance'; level: number }
  | { kind: 'sim'; windMps: number; gradePercent: number; crr: number; cwKgPerM: number };

export type ControlPointConfig = {
  powerRange: { min: number; max: number; increment: number };
  resistanceRange: ResistanceRange;
  /** Wire layout of 0x2AD6; 'legacy' means sint8/sint8/uint8, so the usable maximum is 127. */
  resistanceLayout: 'spec' | 'legacy';
  /** Like many Tacx and Elite units, ignore targets until Start or Resume (0x07). Defaults to true. */
  requireStart?: boolean;
};

export type ControlPointOutcome = {
  opcode: number;
  result: FtmsResult;
  /** The indication to send: [0x80, op, result]. */
  response: Uint8Array;
  /** Fitness Machine Status notifications this procedure causes. */
  statuses: Uint8Array[];
};

/** Op codes this machine implements. Everything else answers "Op Code not supported" (0x02). */
const SUPPORTED = new Set<number>([FTMS_OP.requestControl, FTMS_OP.reset, FTMS_OP.setTargetResistance, FTMS_OP.setTargetPower, FTMS_OP.startOrResume, FTMS_OP.stopOrPause, FTMS_OP.setIndoorBikeSimulation]);

/**
 * The FTMS Control Point procedures of an indoor bike, as a pure state machine. Checks run in the
 * order the specification lists them: an unsupported op code first, then the control permission
 * (every procedure except Request Control needs it), then the parameter length and range.
 */
export class FtmsControlPoint {
  hasControl = false;
  started = false;
  mode: TrainerMode = { kind: 'free' };
  readonly config: ControlPointConfig;

  constructor(config: ControlPointConfig) {
    this.config = config;
  }

  /** What the flywheel does: a target only takes effect once the machine was started, unless configured otherwise. */
  get effectiveMode(): TrainerMode {
    return this.started || this.config.requireStart === false ? this.mode : { kind: 'free' };
  }

  /** The peer disconnected or another client took over: control and targets are gone. */
  releaseControl() {
    this.hasControl = false;
    this.started = false;
    this.mode = { kind: 'free' };
  }

  /** Largest wire value for Set Target Resistance Level: what the range says, bounded by one uint8 (and sint8 in the legacy layout). */
  maxResistanceWire() {
    const legacyMax = this.config.resistanceLayout === 'legacy' ? 127 : 0xffff;
    return Math.min(this.config.resistanceRange.max, legacyMax, 0xff);
  }

  write(bytes: Uint8Array, { rejectControl = false, forceResult = null }: { rejectControl?: boolean; forceResult?: FtmsResult | null } = {}): ControlPointOutcome | null {
    if (bytes.length === 0) return null;
    const opcode = bytes[0];
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const respond = (result: FtmsResult, statuses: Uint8Array[] = []): ControlPointOutcome =>
      ({ opcode, result, response: encodeControlPointResponse(opcode, result), statuses: result === FTMS_RESULT.success ? statuses : [] });

    if (!SUPPORTED.has(opcode)) return respond(FTMS_RESULT.notSupported);

    if (opcode === FTMS_OP.requestControl) {
      if (bytes.length !== 1) return respond(FTMS_RESULT.invalidParameter);
      if (forceResult && forceResult !== FTMS_RESULT.success) return respond(forceResult);
      if (rejectControl) return respond(FTMS_RESULT.controlNotPermitted);
      this.hasControl = true;
      return respond(FTMS_RESULT.success);
    }
    if (!this.hasControl) return respond(FTMS_RESULT.controlNotPermitted);
    if (forceResult && forceResult !== FTMS_RESULT.success) return respond(forceResult);

    switch (opcode) {
      case FTMS_OP.reset:
        if (bytes.length !== 1) return respond(FTMS_RESULT.invalidParameter);
        // A Reset returns the machine to its defaults and releases the control permission.
        this.releaseControl();
        return respond(FTMS_RESULT.success, [Uint8Array.of(FTMS_STATUS.reset)]);
      case FTMS_OP.startOrResume:
        if (bytes.length !== 1) return respond(FTMS_RESULT.invalidParameter);
        this.started = true;
        return respond(FTMS_RESULT.success, [Uint8Array.of(FTMS_STATUS.startedOrResumed)]);
      case FTMS_OP.stopOrPause: {
        // Parameter: 0x01 stop, 0x02 pause.
        if (bytes.length !== 2 || (bytes[1] !== 0x01 && bytes[1] !== 0x02)) return respond(FTMS_RESULT.invalidParameter);
        this.started = false;
        if (bytes[1] === 0x01) this.mode = { kind: 'free' };
        return respond(FTMS_RESULT.success, [encodeStatusStoppedOrPaused(bytes[1] === 0x02)]);
      }
      case FTMS_OP.setTargetPower: {
        if (bytes.length !== 3) return respond(FTMS_RESULT.invalidParameter);
        const watts = data.getInt16(1, true);
        const { min, max } = this.config.powerRange;
        if (watts < min || watts > max) return respond(FTMS_RESULT.invalidParameter);
        this.mode = { kind: 'erg', watts };
        return respond(FTMS_RESULT.success, [encodeStatusTargetPower(watts)]);
      }
      case FTMS_OP.setTargetResistance: {
        // Set Target Resistance Level: one UINT8, unitless with a resolution of 0.1.
        if (bytes.length !== 2) return respond(FTMS_RESULT.invalidParameter);
        const level = bytes[1];
        if (level < Math.max(0, this.config.resistanceRange.min) || level > this.maxResistanceWire()) return respond(FTMS_RESULT.invalidParameter);
        this.mode = { kind: 'resistance', level };
        return respond(FTMS_RESULT.success, [encodeStatusTargetResistance(level)]);
      }
      case FTMS_OP.setIndoorBikeSimulation: {
        // wind sint16 (0.001 m/s), grade sint16 (0.01 %), Crr uint8 (0.0001), Cw uint8 (0.01 kg/m).
        if (bytes.length !== 7) return respond(FTMS_RESULT.invalidParameter);
        const grade = data.getInt16(3, true);
        if (Math.abs(grade) > 10000) return respond(FTMS_RESULT.invalidParameter);
        this.mode = { kind: 'sim', windMps: data.getInt16(1, true) / 1000, gradePercent: grade / 100, crr: bytes[5] / 10000, cwKgPerM: bytes[6] / 100 };
        return respond(FTMS_RESULT.success, [encodeStatusIndoorBikeSimulation(bytes.subarray(1))]);
      }
    }
    return respond(FTMS_RESULT.notSupported);
  }
}

const OP_NAMES: Record<number, string> = {
  [FTMS_OP.requestControl]: 'Request Control',
  [FTMS_OP.reset]: 'Reset',
  [FTMS_OP.setTargetSpeed]: 'Set Target Speed',
  [FTMS_OP.setTargetInclination]: 'Set Target Inclination',
  [FTMS_OP.setTargetResistance]: 'Set Target Resistance Level',
  [FTMS_OP.setTargetPower]: 'Set Target Power',
  [FTMS_OP.setTargetHeartRate]: 'Set Target Heart Rate',
  [FTMS_OP.startOrResume]: 'Start or Resume',
  [FTMS_OP.stopOrPause]: 'Stop or Pause',
  [FTMS_OP.setIndoorBikeSimulation]: 'Set Indoor Bike Simulation Parameters',
};

const RESULT_NAMES: Record<number, string> = {
  [FTMS_RESULT.success]: 'Success',
  [FTMS_RESULT.notSupported]: 'Op Code Not Supported',
  [FTMS_RESULT.invalidParameter]: 'Invalid Parameter',
  [FTMS_RESULT.operationFailed]: 'Operation Failed',
  [FTMS_RESULT.controlNotPermitted]: 'Control Not Permitted',
};

export type DecodedControlPointMessage = {
  /** 'request' (client write), 'response' (indication) or 'status' (Fitness Machine Status notification). */
  kind: 'request' | 'response' | 'status';
  opcode: number;
  name: string;
  text: string;
  /** Request value: watts, level (0.1) or grade percent, when the procedure has one. */
  value?: number;
  result?: string;
};

/** Human-readable meaning of a control point write, indication or status notification. */
export function decodeControlPointMessage(kind: DecodedControlPointMessage['kind'], bytes: Uint8Array): DecodedControlPointMessage {
  const opcode = bytes[0] ?? -1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (kind === 'response') {
    const name = OP_NAMES[bytes[1]] ?? `op 0x${(bytes[1] ?? 0).toString(16)}`;
    const result = RESULT_NAMES[bytes[2]] ?? `0x${(bytes[2] ?? 0).toString(16)}`;
    return { kind, opcode: bytes[1] ?? -1, name, result, text: `${name} → ${result}` };
  }
  if (kind === 'status') {
    switch (opcode) {
      case FTMS_STATUS.startedOrResumed: return { kind, opcode, name: 'Started or Resumed', text: 'Status: started or resumed' };
      case FTMS_STATUS.stoppedOrPaused: return { kind, opcode, name: 'Stopped or Paused', text: `Status: ${bytes[1] === 0x02 ? 'paused' : 'stopped'}` };
      case FTMS_STATUS.reset: return { kind, opcode, name: 'Reset', text: 'Status: reset' };
      case FTMS_STATUS.targetPowerChanged: return { kind, opcode, name: 'Target Power Changed', value: view.getInt16(1, true), text: `Status: target power ${view.getInt16(1, true)} W` };
      case FTMS_STATUS.targetResistanceChanged: return { kind, opcode, name: 'Target Resistance Changed', value: bytes[1], text: `Status: target resistance ${(bytes[1] / 10).toFixed(1)}` };
      case FTMS_STATUS.indoorBikeSimulationChanged: return { kind, opcode, name: 'Indoor Bike Simulation Changed', value: view.getInt16(3, true) / 100, text: `Status: simulation grade ${(view.getInt16(3, true) / 100).toFixed(2)} %` };
      case FTMS_STATUS.controlPermissionLost: return { kind, opcode, name: 'Control Permission Lost', text: 'Status: control permission lost' };
      default: return { kind, opcode, name: 'Status', text: `Status 0x${opcode.toString(16)} (${toHex(bytes)})` };
    }
  }
  const name = OP_NAMES[opcode] ?? `Unknown op 0x${opcode.toString(16)}`;
  switch (opcode) {
    case FTMS_OP.setTargetPower:
      return bytes.length === 3 ? { kind, opcode, name, value: view.getInt16(1, true), text: `${name} ${view.getInt16(1, true)} W` } : { kind, opcode, name, text: `${name} (bad length ${bytes.length})` };
    case FTMS_OP.setTargetResistance:
      return bytes.length === 2 ? { kind, opcode, name, value: bytes[1], text: `${name} ${(bytes[1] / 10).toFixed(1)}` } : { kind, opcode, name, text: `${name} (bad length ${bytes.length})` };
    case FTMS_OP.setIndoorBikeSimulation:
      return bytes.length === 7
        ? { kind, opcode, name, value: view.getInt16(3, true) / 100, text: `${name}: wind ${(view.getInt16(1, true) / 1000).toFixed(3)} m/s, grade ${(view.getInt16(3, true) / 100).toFixed(2)} %, Crr ${(bytes[5] / 10000).toFixed(4)}, Cw ${(bytes[6] / 100).toFixed(2)} kg/m` }
        : { kind, opcode, name, text: `${name} (bad length ${bytes.length})` };
    case FTMS_OP.stopOrPause:
      return { kind, opcode, name, text: `${name} (${bytes[1] === 0x02 ? 'pause' : 'stop'})` };
    default:
      return { kind, opcode, name, text: name };
  }
}
