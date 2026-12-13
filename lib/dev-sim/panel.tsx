import { useEffect, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { DeviceKey, SimWorld, WorldConfig } from './world.ts';

/**
 * The simulator panel: floating, draggable and collapsible, bottom-left. Colours come from the app's
 * design tokens so it follows light and dark. It starts collapsed to a small pill and remembers where it was left.
 */

const PANEL_KEY = 'tempo-dev-sim-panel';
type PanelPlacement = { open: boolean; x: number | null; y: number | null };

function loadPlacement(): PanelPlacement {
  try {
    const stored = JSON.parse(window.localStorage.getItem(PANEL_KEY) ?? 'null') as Partial<PanelPlacement> | null;
    if (stored && typeof stored.open === 'boolean') return { open: stored.open, x: stored.x ?? null, y: stored.y ?? null };
  } catch { /* Fall through to the default. */ }
  return { open: false, x: null, y: null };
}

const field = 'h-7 rounded-md border border-[var(--field-border)] bg-[var(--field-surface)] px-1.5 text-xs text-[var(--text)]';
const button = 'inline-flex h-7 items-center rounded-md border border-[var(--border-strong)] px-2 text-xs text-[var(--text)] hover:bg-[var(--raised)] disabled:opacity-40';
const activeButton = 'inline-flex h-7 items-center rounded-md border border-[var(--brand)] bg-[var(--brand-tint)] px-2 text-xs text-[var(--text)]';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-[var(--border)] px-3 py-2">
      <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{title}</h3>
      {children}
    </section>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="size-3.5 accent-[var(--brand)]" />
      {label}
    </label>
  );
}

function Slider({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (value: number) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
      <span className="w-14 shrink-0">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="min-w-0 flex-1 accent-[var(--brand)]" />
      <span className="w-14 shrink-0 text-right tabular-nums text-[var(--text)]">{Math.round(value)} {unit}</span>
    </label>
  );
}

export function SimPanel({ world }: { world: SimWorld }) {
  useSyncExternalStore(world.subscribe, () => world.version, () => 0);
  const [, tick] = useReducer((count: number) => count + 1, 0);
  const [placement, setPlacement] = useState<PanelPlacement>({ open: false, x: null, y: null });
  const [ready, setReady] = useState(false);
  const [copied, setCopied] = useState(false);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const chooser = useSyncExternalStore((listener) => world.bluetooth.onChooserChange(listener), () => world.bluetooth.chooser, () => null);

  useEffect(() => {
    setPlacement(loadPlacement());
    setReady(true);
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, []);

  function save(next: PanelPlacement) {
    setPlacement(next);
    try { window.localStorage.setItem(PANEL_KEY, JSON.stringify(next)); } catch { /* Placement is a convenience. */ }
  }

  function startDrag(event: React.PointerEvent) {
    const box = root.current?.getBoundingClientRect();
    if (!box || (event.target as HTMLElement).closest('button')) return;
    drag.current = { dx: event.clientX - box.left, dy: event.clientY - box.top };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function moveDrag(event: React.PointerEvent) {
    if (!drag.current) return;
    const x = Math.max(0, Math.min(window.innerWidth - 80, event.clientX - drag.current.dx));
    const y = Math.max(0, Math.min(window.innerHeight - 32, event.clientY - drag.current.dy));
    setPlacement((current) => ({ ...current, x, y }));
  }
  function endDrag() {
    if (!drag.current) return;
    drag.current = null;
    save(placement);
  }

  if (!ready) return null;
  const open = placement.open || chooser !== null;
  const state = world.state();
  const { config, faults } = world;
  const set = (patch: Partial<WorldConfig>) => { Object.assign(config, patch); world.applyConfig(); };
  const setDevice = (key: DeviceKey, on: boolean) => { config.enabled[key] = on; world.applyConfig(); };
  const placed = placement.x !== null && placement.y !== null;
  const style = placed ? { left: placement.x!, top: placement.y! } : { left: 8, bottom: 'max(8px, env(safe-area-inset-bottom))' };

  const peripherals = world.peripherals;
  const deviceRows: Array<{ key: DeviceKey; label: string; connected: boolean }> = [
    { key: 'trainer', label: config.trainerVariant === 'ftms' ? 'SIM KICKR 5A1F' : 'SIM Power Meter', connected: state.connected.trainer },
    { key: 'hrm', label: 'SIM HRM 2F', connected: peripherals.hrm.connected },
    { key: 'cadence', label: 'SIM CAD 3B', connected: peripherals.cadence.connected },
  ];
  const log = world.log().slice(-14).reverse();

  return (
    <div ref={root} data-testid="dev-sim-panel" style={{ position: 'fixed', zIndex: 40, ...style }} className="font-sans text-[var(--text)]">
      {!open ? (
        <button type="button" aria-label="Open device simulator" onClick={() => save({ ...placement, open: true })} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--raised)] px-2.5 text-[11px] text-[var(--text-secondary)] opacity-80 shadow-[var(--shadow-raised)] hover:opacity-100">
          <span aria-hidden="true" className={`size-2 rounded-full ${state.connected.trainer ? 'bg-[var(--status-success)]' : 'bg-[var(--text-muted)]'}`} />
          Simulator
        </button>
      ) : (
        <div className="flex max-h-[min(70vh,640px)] w-[min(340px,calc(100vw-16px))] flex-col overflow-hidden rounded-xl border border-[var(--border-strong)] bg-[var(--raised)] shadow-[var(--shadow-overlay)]">
          <div onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} className="flex cursor-grab touch-none items-center gap-2 px-3 py-2 active:cursor-grabbing">
            <span className="rounded bg-[var(--status-warning-tint)] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[var(--status-warning)]">Dev</span>
            <h2 className="flex-1 text-[13px] font-medium">Simulator</h2>
            <button type="button" className={button} onClick={() => world.reset()}>Reset</button>
            <button type="button" aria-label="Collapse simulator" className={button} onClick={() => save({ ...placement, open: false })}>–</button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {chooser ? (
              <Section title="Bluetooth chooser">
                <p className="mb-1.5 text-xs text-[var(--text-secondary)]">This page wants to pair a device.</p>
                {chooser.matches.length === 0 ? <p className="text-xs text-[var(--text-muted)]">No matching devices.</p> : null}
                <ul className="flex flex-col gap-1">
                  {chooser.matches.map((match) => (
                    <li key={match.id}><button type="button" className={`${button} w-full justify-start`} onClick={() => chooser.choose(match.id)}>{match.name}</button></li>
                  ))}
                </ul>
                <button type="button" className={`${button} mt-1.5`} onClick={() => chooser.choose(null)}>Cancel</button>
              </Section>
            ) : null}

            <Section title="Devices">
              <ul className="flex flex-col gap-1">
                {deviceRows.map(({ key, label, connected }) => (
                  <li key={key} className="flex items-center gap-2">
                    <Check label={label} checked={config.enabled[key]} onChange={(on) => setDevice(key, on)} />
                    <span className={`ml-auto text-[11px] ${connected ? 'text-[var(--status-success)]' : 'text-[var(--text-muted)]'}`}>{connected ? 'connected' : config.enabled[key] ? 'advertising' : 'off'}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">
                <select aria-label="Trainer type" className={`${field} col-span-2`} value={config.trainerVariant} onChange={(event) => set({ trainerVariant: event.target.value as WorldConfig['trainerVariant'] })}>
                  <option value="ftms">Smart trainer (FTMS)</option>
                  <option value="power-meter">Power meter only (CPS)</option>
                </select>
                <Check label="Trainer relays HR" checked={config.hrPassthrough} onChange={(on) => set({ hrPassthrough: on })} />
                <Check label="Split Indoor Bike Data" checked={config.splitMoreData} onChange={(on) => set({ splitMoreData: on })} />
                <Check label="HRM 16-bit value" checked={config.hrmUint16} onChange={(on) => set({ hrmUint16: on })} />
                <Check label="HRM contact lost" checked={config.hrmContactLost} onChange={(on) => set({ hrmContactLost: on })} />
                <Check label="Legacy resistance range" checked={config.resistanceLayout === 'legacy'} onChange={(on) => set({ resistanceLayout: on ? 'legacy' : 'spec' })} />
                <label className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">Rate
                  <select aria-label="Indoor Bike Data rate" className={field} value={config.indoorBikeHz} onChange={(event) => set({ indoorBikeHz: Number(event.target.value) })}>
                    {[1, 2, 3, 4].map((hz) => <option key={hz} value={hz}>{hz} Hz</option>)}
                  </select>
                </label>
                <label className="col-span-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">Chooser
                  <select aria-label="Chooser behaviour" className={field} value={world.bluetooth.globallyDisabled ? 'disabled' : world.bluetooth.chooserMode} onChange={(event) => {
                    const value = event.target.value;
                    world.bluetooth.globallyDisabled = value === 'disabled';
                    if (value !== 'disabled') world.bluetooth.chooserMode = value as 'auto' | 'ask' | 'cancel';
                    world.changed();
                  }}>
                    <option value="auto">Auto-pick first match</option>
                    <option value="ask">Ask me</option>
                    <option value="cancel">Cancel</option>
                    <option value="disabled">Bluetooth disabled</option>
                  </select>
                </label>
              </div>
            </Section>

            <Section title="Rider">
              <div className="flex flex-col gap-1">
                <Slider label="Cadence" value={state.rider.targetCadenceRpm} min={0} max={130} unit="rpm" onChange={(value) => world.setCadence(value)} />
                <Slider label="Effort" value={state.rider.effortWatts} min={0} max={600} step={5} unit="W" onChange={(value) => world.setEffort(value)} />
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"><span className="w-14">FTP</span>
                  <input type="number" aria-label="FTP" min={50} max={600} value={state.rider.ftpWatts} onChange={(event) => world.setFtp(Number(event.target.value) || 250)} className={`${field} w-20`} /> W
                </label>
                <div className="mt-1 flex gap-1.5">
                  <button type="button" className={button} onClick={() => { world.model.sprint(10); world.changed(); }}>Sprint +400 W</button>
                  <button type="button" className={state.cadenceRpm < 1 ? activeButton : button} onClick={() => { world.model.stopPedalling(state.cadenceRpm >= 1); world.changed(); }}>{state.cadenceRpm < 1 ? 'Resume pedalling' : 'Stop pedalling'}</button>
                </div>
              </div>
            </Section>

            <Section title="Trainer state">
              <dl className="grid grid-cols-[auto_1fr_auto_1fr] gap-x-2 gap-y-0.5 text-xs tabular-nums">
                <dt className="text-[var(--text-muted)]">Mode</dt><dd data-testid="sim-mode">{state.mode}</dd>
                <dt className="text-[var(--text-muted)]">Control</dt><dd>{state.hasControl ? 'granted' : 'none'}</dd>
                <dt className="text-[var(--text-muted)]">Target</dt><dd data-testid="sim-target">{state.targetPowerWatts !== null ? `${state.targetPowerWatts} W` : state.resistanceLevel !== null ? `level ${state.resistanceLevel.toFixed(1)}` : '–'}</dd>
                <dt className="text-[var(--text-muted)]">Power</dt><dd>{state.powerWatts} W</dd>
                <dt className="text-[var(--text-muted)]">Grade</dt><dd>{state.gradePercent.toFixed(1)} %</dd>
                <dt className="text-[var(--text-muted)]">Cadence</dt><dd>{Math.round(state.cadenceRpm)} rpm</dd>
                <dt className="text-[var(--text-muted)]">Speed</dt><dd>{state.speedKmh.toFixed(1)} km/h</dd>
                <dt className="text-[var(--text-muted)]">Heart</dt><dd>{state.heartRateBpm} bpm</dd>
              </dl>
            </Section>

            <Section title="Faults">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={button} onClick={() => world.fault('disconnect', { device: 'trainer' })}>Drop trainer</button>
                <button type="button" className={button} onClick={() => world.fault('disconnect', { device: 'hrm' })}>Drop HRM</button>
                <button type="button" className={button} onClick={() => world.fault('disconnect', { device: 'cadence' })}>Drop cadence</button>
                <button type="button" className={faults.silent.trainer ? activeButton : button} onClick={() => world.fault('silent', { device: 'trainer', on: !faults.silent.trainer })}>Go silent</button>
                <button type="button" className={faults.rejectControl ? activeButton : button} onClick={() => world.fault('rejectControl', { on: !faults.rejectControl })}>Reject control</button>
                <button type="button" className={faults.failNext > 0 ? activeButton : button} onClick={() => world.fault('failNext', { count: faults.failNext > 0 ? 0 : 3 })}>Fail next 3{faults.failNext > 0 ? ` (${faults.failNext})` : ''}</button>
                <button type="button" className={faults.slowControlPoint ? activeButton : button} onClick={() => world.fault('slowControlPoint', { on: !faults.slowControlPoint })}>Slow control (2 s)</button>
                <button type="button" className={faults.dropRate > 0 ? activeButton : button} onClick={() => world.fault('dropNotifications', { on: faults.dropRate === 0, rate: 0.1 })}>Drop 10 %</button>
                <button type="button" className={button} onClick={() => world.fault('takeControl')}>Take over control</button>
                <button type="button" className={button} onClick={() => world.fault('clear')}>Clear faults</button>
              </div>
              <label className="mt-2 flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">Back after
                <select aria-label="Reconnect after" className={field} value={config.reconnectAfterSec ?? 'never'} onChange={(event) => set({ reconnectAfterSec: event.target.value === 'never' ? null : Number(event.target.value) })}>
                  {[0, 3, 5, 10, 30].map((seconds) => <option key={seconds} value={seconds}>{seconds} s</option>)}
                  <option value="never">never</option>
                </select>
              </label>
            </Section>

            <Section title="Control point log">
              <div className="mb-1 flex gap-1.5">
                <button type="button" className={button} onClick={() => {
                  const text = world.log().map((entry) => `${new Date(entry.at).toISOString().slice(11, 23)} ${entry.kind.padEnd(8)} ${entry.hex.padEnd(24)} ${entry.text}${entry.delivered ? '' : ' (not delivered)'}`).join('\n');
                  void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
                }}>{copied ? 'Copied' : 'Copy'}</button>
                <button type="button" className={button} onClick={() => world.clearLog()}>Clear</button>
              </div>
              {log.length === 0 ? <p className="text-xs text-[var(--text-muted)]">No traffic yet.</p> : (
                <ol data-testid="sim-log" className="flex flex-col gap-0.5 font-mono text-[11px] leading-tight">
                  {log.map((entry, index) => (
                    <li key={`${entry.at}-${index}`} className="flex gap-1.5">
                      <span className="shrink-0 text-[var(--text-muted)]">{new Date(entry.at).toISOString().slice(14, 23)}</span>
                      <span className="shrink-0 text-[var(--text-muted)]">{entry.kind === 'request' ? '→' : entry.kind === 'response' ? '←' : '·'}</span>
                      <span className="shrink-0">{entry.hex}</span>
                      <span className="min-w-0 break-words text-[var(--text-secondary)]">{entry.text}{entry.delivered ? '' : ' (not delivered)'}</span>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
