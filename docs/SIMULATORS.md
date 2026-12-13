# Device and Strava simulators

Development tools for testing the ride loop on a computer with no trainer, no sensors and no Strava
account. They simulate **beneath** the app: a virtual Web Bluetooth stack that speaks the real
Bluetooth SIG byte formats, and a local HTTP server that behaves like Strava. The app's own code
(`RideDeviceManager`, `ble-parsers.ts`, `ftms-control.ts`, `trainer-command.ts`, the recorder and the
Strava services) runs unchanged. None of it ships: the simulator is behind a `NODE_ENV` check, absent
from production bundles (`pnpm check:no-sim-in-prod`) and inert on the server in production.

## Virtual Bluetooth

Open any page of a dev server with `?sim=1` (remembered in `localStorage['tempo-dev-sim']`; `?sim=0`
turns it off; `NEXT_PUBLIC_TEMPO_DEVICE_SIM=1` at dev-server start turns it on for everyone). It works
in any browser, Safari and Firefox included, because it installs `navigator.bluetooth` itself. The page
reloads its Bluetooth checks once after installing. A small **Simulator** pill appears bottom-left; open
it for the panel.

Simulated devices (all encoded from the specifications, in `lib/dev-sim/encoders.ts`):

| Device | Services |
| --- | --- |
| **SIM KICKR 5A1F** | FTMS 0x1826: Feature 0x2ACC, Indoor Bike Data 0x2AD2 (1 to 4 Hz, optional More Data split, optional heart rate), Supported Power Range 0x2AD8, Supported Resistance Level Range 0x2AD6 (spec 6-byte or legacy 3-byte layout), Control Point 0x2AD9 (Request Control, Reset, Set Target Resistance (UINT8, 0.1), Set Target Power, Start/Resume, Stop/Pause, Set Indoor Bike Simulation), Status 0x2ADA. Cycling Power 0x1818 with crank data and CSC 0x1816 wheel and crank at 1 Hz. |
| **SIM Power Meter** | Cycling Power only (the "power-only trainer" variant, chosen in the panel). |
| **SIM HRM 2F** | Heart Rate 0x180D at 1 Hz: uint8 or uint16, sensor contact, RR intervals. |
| **SIM CAD 3B** | CSC 0x1816, crank only. |

The Web Bluetooth surface follows Chrome: `requestDevice` filters, `optionalServices` (an unlisted
service is a `SecurityError`), `NotFoundError` for a missing service or a cancelled chooser, the
"globally disabled" error, user-gesture requirement where the browser reports user activation, 300 to
800 ms connects and 20 to 60 ms GATT operations, `gattserverdisconnected`, notifications and
indications as `characteristicvaluechanged`, and stale characteristics after a reconnect.

Physics (`lib/dev-sim/model.ts`, seeded and deterministic): ERG follows its target with a 1.5 s lag and
loses it below 40 rpm; resistance gives `20 W x level x (cadence / 90)` (level 10.0 at 90 rpm is 200 W);
simulation and free ride use the rider's effort with a bike model (80 kg, Crr, Cw and grade from the
command); heart rate follows load with a 30 s rise and 45 s fall. Everything runs on real time (x1):
the ride timer cannot follow a faster clock, so there is no speed-up.

### Panel and script API

The panel (draggable, collapsible, remembers its place) has Devices, Rider, Trainer state, Faults and a
decoded control point log with Copy. The chooser can auto-pick, ask in the panel, cancel, or report
Bluetooth as disabled. Scripts use `window.__tempoSim`:

- `devices`, `state()`, `log()` (decoded control point traffic: `kind`, `hex`, `name`, `text`, `result`), `clearLog()`, `reset()`
- `setCadence(rpm)`, `setEffort(watts)`, `setFtp(watts)`, `sprint()`, `stopPedalling()`
- `configure({ trainerVariant, hrPassthrough, splitMoreData, resistanceLayout, chooser, bluetoothDisabled, ... })`
- `fault(name, options)`: `disconnect` (`device`, `reconnectAfterSec`, `null` = never back), `silent`, `rejectControl`, `failNext` (`count`), `slowControlPoint`, `dropNotifications` (`rate`), `takeControl`, `clear`

## Strava simulator

```bash
pnpm sim:strava            # http://127.0.0.1:5175, --port to change, --process-ms for upload processing time
```

Start the dev server with the simulator's addresses and throwaway credentials (never commit them):

```bash
STRAVA_CLIENT_ID=sim STRAVA_CLIENT_SECRET=sim \
STRAVA_TOKEN_ENCRYPTION_KEY=$(openssl rand -hex 32) \
STRAVA_OAUTH_BASE_URL=http://127.0.0.1:5175/oauth \
STRAVA_API_BASE_URL=http://127.0.0.1:5175/api/v3 \
AUTH_URL=http://localhost:3317 DATABASE_URL=<disposable database> pnpm exec next dev -p 3317
```

`STRAVA_OAUTH_BASE_URL` (authorize, token, revoke) sits next to `STRAVA_API_BASE_URL` and has the same
guard: only `http://localhost` or `http://127.0.0.1`, and ignored in production.

It implements what the app calls: `/oauth/authorize` (Authorize or Cancel, and a checkbox to withhold
`activity:write`), `/oauth/token` (authorization code and refresh grants with rotating refresh tokens),
`/oauth/revoke` and `/oauth/deauthorize`, and under `/api/v3` `GET /athlete`, `POST /uploads`
(multipart, validates `data_type` and the file), `GET /uploads/:id` (processing for 5 s, then the activity,
or an error such as the duplicate message), `GET`/`PUT /activities/:id`. Control (JSON bodies only; requests must be addressed to localhost or 127.0.0.1): `POST /__sim/fault`
(`rate-limit`, `revoked`, `upload-error`, `slow`, `short-expiry`, `expire-tokens`, `deny-write`, `clear`,
`reset`), `GET /__sim/state` (uploads with parsed TCX facts) and `GET /__sim/uploads/:id/file`.

## Scripts

Opt-in; not part of `pnpm test`. They only drive a local dev server.

```bash
pnpm sim:ride -- --base http://localhost:3317 --email mara@demo.local --password demo1234 --out ./sim-out
pnpm sim:strava-flow -- --base http://localhost:3317 --strava http://127.0.0.1:5175 --out ./sim-out
pnpm check:no-sim-in-prod  # after: pnpm exec next build
```

`sim:ride` (installed Chrome if present, else bundled Chromium) rides a free ride, a seeded workout
compressed to under two minutes in ERG (steady, ramp up, ramp down, free ride, resistance, cadence and
cue) and a trainer drop in mid-ride; it asserts on the decoded control point log and on screen, saves
each ride, writes `sim-ride-report.txt` and screenshots to `--out`, and exits non-zero on a failed
check. `sim:strava-flow` needs `pnpm sim:strava` and a dev server with the Strava variables above.

## Limits

The simulator does not exercise the operating system's Bluetooth stack, Chrome's real chooser and
permission prompts, or the Electron desktop `select-bluetooth-device` path. Test those with a real
trainer, or with nRF Connect on a phone advertising an FTMS peripheral. Real trainers differ in
quirks (resistance range layouts, More Data splits, response timing): the toggles cover the ones seen
so far. Strava's real duplicate detection, rate-limit windows and processing times are approximated.
