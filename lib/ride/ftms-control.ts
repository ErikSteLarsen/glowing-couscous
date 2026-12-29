/** FTMS Control Point (0x2AD9) request encoders and response parsing. */

const FTMS_OPCODES = {
  requestControl: 0x00,
  setTargetResistance: 0x04,
  setTargetPower: 0x05,
  startOrResume: 0x07,
  setIndoorBikeSimulation: 0x11,
  responseCode: 0x80,
} as const;

export type FtmsResultCode = 'success' | 'not-supported' | 'invalid-parameter' | 'operation-failed' | 'control-not-permitted' | 'unknown';

const RESULT_CODES: Record<number, FtmsResultCode> = {
  0x01: 'success',
  0x02: 'not-supported',
  0x03: 'invalid-parameter',
  0x04: 'operation-failed',
  0x05: 'control-not-permitted',
};

function clampInt(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function encodeRequestControl(): Uint8Array {
  return Uint8Array.of(FTMS_OPCODES.requestControl);
}

export function encodeStartOrResume(): Uint8Array {
  return Uint8Array.of(FTMS_OPCODES.startOrResume);
}

function encodeSignedTarget(opcode: number, target: number): Uint8Array {
  const bytes = new Uint8Array(3);
  bytes[0] = opcode;
  new DataView(bytes.buffer).setInt16(1, clampInt(target, -32768, 32767), true);
  return bytes;
}

/** ERG target in watts as sint16. */
export function encodeSetTargetPower(watts: number): Uint8Array {
  return encodeSignedTarget(FTMS_OPCODES.setTargetPower, watts);
}

export type IndoorBikeSimulation = {
  windSpeedMps?: number;
  gradePercent?: number;
  rollingResistance?: number;
  windResistanceKgPerM?: number;
};

/** Indoor bike simulation parameters used for free ride (flat road) or slope mode. */
export function encodeSetIndoorBikeSimulation({ windSpeedMps = 0, gradePercent = 0, rollingResistance = 0.004, windResistanceKgPerM = 0.51 }: IndoorBikeSimulation = {}): Uint8Array {
  const bytes = new Uint8Array(7);
  const data = new DataView(bytes.buffer);
  data.setUint8(0, FTMS_OPCODES.setIndoorBikeSimulation);
  data.setInt16(1, clampInt(windSpeedMps * 1000, -32768, 32767), true);
  data.setInt16(3, clampInt(gradePercent * 100, -32768, 32767), true);
  data.setUint8(5, clampInt(rollingResistance * 10000, 0, 0xff));
  data.setUint8(6, clampInt(windResistanceKgPerM * 100, 0, 0xff));
  return bytes;
}

export type FtmsControlResponse = { requestOpcode: number; result: FtmsResultCode };

/** Parses a control point indication; returns null for anything that is not a 0x80 response. */
export function parseControlPointResponse(input: DataView | ArrayBuffer | Uint8Array): FtmsControlResponse | null {
  const bytes = input instanceof Uint8Array ? input : input instanceof DataView ? new Uint8Array(input.buffer, input.byteOffset, input.byteLength) : new Uint8Array(input);
  if (bytes.length < 3 || bytes[0] !== FTMS_OPCODES.responseCode) return null;
  return { requestOpcode: bytes[1], result: RESULT_CODES[bytes[2]] ?? 'unknown' };
}

/** The trainer mode the rider wants: an ERG target in watts, or free ride on a flat road. */
export type ErgCommand = { mode: 'erg'; watts: number } | { mode: 'free' } | { mode: 'slope'; gradePercent: number } | { mode: 'resistance' };

export type TrainerControlState =
  | { kind: 'idle' | 'applying' | 'failed' }
  | { kind: 'applied'; command: ErgCommand };

/**
 * Set Target Resistance Level (0x04): one UINT8 parameter, unitless with 0.1 resolution, so the
 * wire value is the level the trainer reports in its Supported Resistance Level Range (0x2AD6,
 * also in 0.1 units): minimum, maximum (SINT8 each) and minimum increment (UINT8), three octets.
 * Some trainers expose the range as SINT16/SINT16/UINT16 (six octets); both layouts are read.
 * The target is a quarter of the way up the range, snapped to the increment and kept inside both
 * the range and what one unsigned byte can carry. Returns null when the range is unusable.
 */
export function resistanceTarget(range: DataView): Uint8Array | null {
  let min: number;
  let max: number;
  let increment: number;
  if (range.byteLength >= 6) {
    min = range.getInt16(0, true);
    max = range.getInt16(2, true);
    increment = range.getUint16(4, true);
  } else if (range.byteLength >= 3) {
    min = range.getInt8(0);
    max = range.getInt8(1);
    increment = range.getUint8(2);
  } else return null;
  if (max < min || max < 0) return null;
  increment = Math.max(1, increment);
  const low = Math.max(min, 0);
  const snapped = low + Math.floor((max - low) / (4 * increment)) * increment;
  return Uint8Array.of(FTMS_OPCODES.setTargetResistance, clampInt(snapped, low, Math.min(max, 0xff)));
}

const CONTROL_RESPONSE_TIMEOUT_MS = 5000;
const RETRY_DELAY_MS = 2000;
const WRITE_RETRY_LIMIT = 3;

/**
 * One connection's FTMS control point: request/response matching, the 5 s response timeout and
 * up to three attempts, each retried 2 s after the previous one failed or timed out. It stops when `signal` aborts. The caller owns the desired
 * command, so a new session after a reconnect replays the latest one.
 */
export class FtmsControlSession {
  private granted = false;
  private busy = false;
  private failures = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  /** Set once the ride is over. 'first' writes without asking for control; retries no longer wait. */
  private releasing: 'first' | 'again' | null = null;
  private onResponse?: (response: FtmsControlResponse) => void;
  private readonly characteristic: BluetoothRemoteGATTCharacteristic;
  private readonly signal: AbortSignal;
  private readonly desiredCommand: () => ErgCommand | null;
  private readonly readResistanceRange?: () => Promise<DataView>;
  private readonly report: (state: TrainerControlState) => void;
  private resistanceBytes: Uint8Array | null | undefined;

  constructor(characteristic: BluetoothRemoteGATTCharacteristic, signal: AbortSignal, desiredCommand: () => ErgCommand | null, readResistanceRange?: () => Promise<DataView>, report: (state: TrainerControlState) => void = () => {}) {
    this.characteristic = characteristic;
    this.signal = signal;
    this.desiredCommand = desiredCommand;
    this.readResistanceRange = readResistanceRange;
    this.report = report;
    signal.addEventListener('abort', () => {
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }, { once: true });
  }

  handleIndication(value: DataView) {
    const response = parseControlPointResponse(value);
    if (response) this.onResponse?.(response);
  }

  /** Starts a fresh retry budget after the rider asks to try trainer control again. */
  retry() {
    if (this.failures < WRITE_RETRY_LIMIT) return;
    this.failures = 0;
    this.push();
  }

  /**
   * The ride is over: the latest command goes out as soon as the procedure in flight ends. Tempo held control
   * moments ago, so it writes without asking again, which a trainer that stopped answering would never get past.
   */
  release() {
    this.releasing = 'first';
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.failures = 0;
    this.push();
  }

  /** Keep retrying the latest target without restarting the budget on every ramp adjustment. */
  push() {
    if (this.signal.aborted || this.busy || this.retryTimer || this.failures >= WRITE_RETRY_LIMIT || !this.desiredCommand()) return false;
    this.busy = true;
    this.report({ kind: 'applying' });

    const send = async () => {
      let command = this.desiredCommand();
      try {
        if (!this.granted && this.releasing !== 'first') {
          const request = await this.procedure(encodeRequestControl());
          if (request !== 'success') throw new Error('The trainer didn’t let Tempo control it.');
          const start = await this.procedure(encodeStartOrResume());
          if (start === 'control-not-permitted') throw new Error('The trainer stopped letting Tempo control it.');
          this.granted = true;
        }
        command = this.desiredCommand();
        if (!command) {
          this.report({ kind: 'idle' });
          return;
        }
        if (command.mode === 'resistance' && this.resistanceBytes === undefined) {
          const range = this.readResistanceRange ? await this.answered(this.readResistanceRange()).catch(() => null) : null;
          this.resistanceBytes = range ? resistanceTarget(range) : null;
          if (this.desiredCommand() !== command) return;
        }
        const bytes = command.mode === 'erg' ? encodeSetTargetPower(command.watts)
          : command.mode === 'resistance' ? this.resistanceBytes ?? encodeSetIndoorBikeSimulation()
            : encodeSetIndoorBikeSimulation({ gradePercent: command.mode === 'slope' ? command.gradePercent : 0 });
        if (this.releasing) this.releasing = 'again';
        let result = await this.procedure(bytes);
        if (command.mode === 'resistance' && bytes[0] === FTMS_OPCODES.setTargetResistance && (result === 'not-supported' || result === 'invalid-parameter')) {
          this.resistanceBytes = null;
          if (this.desiredCommand() !== command) return;
          result = await this.procedure(encodeSetIndoorBikeSimulation());
        }
        if (result !== 'success') throw new Error('The trainer didn’t accept the target.');
        this.failures = 0;
        const acknowledged = command.mode === 'resistance' && !this.resistanceBytes ? { mode: 'free' as const } : command;
        this.report({ kind: 'applied', command: acknowledged });
      } catch {
        this.granted = false;
        if (this.signal.aborted) return;
        this.failures += 1;
        if (this.failures >= WRITE_RETRY_LIMIT) {
          this.report({ kind: 'failed' });
        } else {
          this.retryTimer = setTimeout(() => {
            this.retryTimer = null;
            this.push();
          }, this.releasing ? 0 : RETRY_DELAY_MS);
        }
      } finally {
        this.busy = false;
        if (!this.signal.aborted && this.desiredCommand() !== command) this.push();
      }
    };
    void send();
    return true;
  }

  /** `work`, unless the trainer takes longer than the response timeout or the session ends. */
  private async answered<T>(work: Promise<T>): Promise<T> {
    const { signal } = this;
    const gaveUp = Promise.withResolvers<never>();
    const abort = () => gaveUp.reject(signal.reason);
    const timer = setTimeout(() => gaveUp.reject(new Error('The trainer didn’t respond, so ERG may not work.')), CONTROL_RESPONSE_TIMEOUT_MS);
    signal.addEventListener('abort', abort, { once: true });
    try {
      return await Promise.race([work, gaveUp.promise]);
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }

  private async procedure(bytes: Uint8Array) {
    const { characteristic, signal } = this;
    signal.throwIfAborted();
    const { promise, resolve } = Promise.withResolvers<FtmsResultCode>();
    this.onResponse = (response) => {
      if (response.requestOpcode === bytes[0]) resolve(response.result);
    };

    try {
      const write = Promise.resolve().then(() => {
        signal.throwIfAborted();
        const buffer = bytes.slice().buffer;
        return characteristic.writeValueWithResponse ? characteristic.writeValueWithResponse(buffer) : characteristic.writeValue(buffer);
      });
      // The limit covers the write too: a trainer can answer before a write that then never settles.
      const [, result] = await this.answered(Promise.all([write, promise]));
      signal.throwIfAborted();
      return result;
    } finally {
      this.onResponse = undefined;
    }
  }
}
