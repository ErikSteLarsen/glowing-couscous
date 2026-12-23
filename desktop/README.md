# Tempo desktop app

The desktop app is Tempo in its own window: it opens the site's Home with
the full navigation, and the website calls it "the desktop app". The website runs
everything, including rides, which talk to your trainer, heart-rate strap, and
cadence sensor through Web Bluetooth. The app adds Bluetooth on every system
(Linux included), local ride backups, and browser-style navigation: **Go → Back,
Forward, Home** (Alt+Left, Alt+Right, Alt+Home; Cmd+[, Cmd+], Cmd+Shift+H on
macOS), mouse back and forward buttons, and on macOS three-finger swipes when
Trackpad's swipe-between-pages setting allows them. **Continue with Google**
and **Connect Strava** (for uploading saved rides) open your system browser. When prompted, choose
**Open Tempo** to finish in the app. Your browser and app keep separate
Tempo sessions.

## Update the app

Tempo checks GitHub Releases after launch and periodically while open.
When a newer installer is available, **Download** opens it in your browser.
Follow the steps for your system. **Remind me tomorrow** defers the reminder for
24 hours. **Skip this version** suppresses it until another version is available.
Use **Help → Check for updates…** to check manually.
Press Alt to show the menu on Linux and Windows.

### New in 0.8.0

Tempo now defaults to https://www.temporide.app, where you’ll need to sign in once more.
If you used https://glowing-couscous-delta.vercel.app, Tempo keeps opening it
until a startup check finds no unsaved rides in its local backups.

### New in 0.7.0

- The app is now called Tempo. Settings, sign-ins and ride backups carry over.
  macOS, and Linux with a keyring, may ask you to sign in once more. On macOS and
  with a Linux AppImage, delete the old TempoBuilder app yourself.

### New in 0.6.0

- A ride finished without a connection saves by itself when the connection
  returns, also after a restart.
- Without a connection the app says so, tells you whether unsaved rides are kept on
  this computer, and opens Tempo by itself when it can.
- Closing the window ends the app.

## Install and open a ride

1. Download the installer from the repository's GitHub Releases. On Windows,
   run `Tempo-Ride-Windows-Setup.exe` (x64). On macOS, open
   `Tempo-Ride-macOS-arm64.dmg` for Apple silicon or `Tempo-Ride-macOS-x64.dmg`
   for Intel, then drag Tempo to Applications. If an older **Tempo Ride** or
   **TempoBuilder** app is in Applications, quit it and move it to the Trash
   first: both claim the same ride links. Settings and ride backups stay. On Linux (x64), install
   `Tempo-Ride-Linux.deb` using your package manager or use the AppImage
   instructions below.
2. Open Tempo. Enter your Tempo site URL, then select **Open Tempo** to
   remember that site and open its Home in the app. Sign in there once; the app keeps
   its own sign-in, separate from your browser's.
3. Use it like the website, or start from the website: on a bike workout choose
   **Start workout → Open in the desktop app** and approve the browser prompt. If the app
   asks **Trust <origin>?**, check that it shows your Tempo site before accepting.
   If the app is signed in to another account, the ride says so and offers **Sign out**.
4. Use the controls on the ride page to connect your trainer and sensors. Pick
   each device in the Bluetooth dialog and follow any pairing prompts.

The Windows installer is unsigned. If SmartScreen appears for an installer you
trust, select **More info** and **Run anyway** when available. The macOS build
uses an ad hoc signature and has no Apple notarization. If Gatekeeper stops an
app you trust, right-click **Tempo** in Finder and choose **Open** on macOS
versions that offer the override there. On current macOS versions, attempt to
open it, then choose **Open Anyway** in **System Settings → Privacy & Security**.
See [Apple's Gatekeeper instructions](https://support.apple.com/en-us/102445).

### Linux AppImage

From a repository checkout, run the install script with the downloaded file.
The script also accepts a local build at `desktop/dist/Tempo-Ride-Linux.AppImage`
when you omit the argument.

```sh
desktop/scripts/install-linux.sh ~/Downloads/Tempo-Ride-Linux.AppImage
xdg-mime query default x-scheme-handler/tempo-ride
```

The installer copies the executable to `~/Applications/Tempo.AppImage`
(and removes the `~/Applications/Tempo-Ride.AppImage` that older releases installed),
adds the icon and launcher under `${XDG_DATA_HOME:-$HOME/.local/share}`, and
registers `tempo-ride.desktop` for ride links. Linux Bluetooth requires BlueZ
running with an enabled Bluetooth adapter. The app enables Chromium's Web
Bluetooth feature on Linux. The picker suggests device types from their names.

## Without an internet connection

The website runs the app, so opening a page or starting a ride needs a connection.
A ride that has started doesn't:

- **The connection drops during a ride.** The trainer, recording and the open ride
  view carry on. The route or YouTube view picked in the ride setup loads
  before Start, though a YouTube video itself needs the connection.
- **You finish without a connection.** The ride is kept on this computer. The page
  tries again every 15 seconds and saves the ride when Tempo answers.
- **You close the app before that, or it crashes.** The backup stays. A finished ride
  saves by itself when Home next opens with a connection. An unfinished one is
  offered there to continue or save.
- **You open the app without a connection.** It says Tempo can't be reached,
  whether unsaved rides are kept on this computer, and opens the page by itself
  when the site answers. **Use another site** changes the site URL.

Upload to Strava once the ride is saved, from the ride or from Activities.

## Staying awake during a ride

A ride (and the Block timer) asks to stay awake from the first second until it is
saved or discarded, paused or not, and lets go when the rider leaves the page.

**Desktop app.** The page tells the app when a ride runs (`setRideAwake`). The app
then holds Electron's `prevent-display-sleep` power-save blocker, which also stops
idle system sleep, whether the window is focused, covered, minimized or hidden, and
turns off background throttling for the page. Both end when the ride ends, the page
navigates or reloads, the renderer crashes, or the window closes.
`prevent-app-suspension` is not needed: the display blocker takes precedence and
includes it. The app cannot stop sleep the rider or system asks for: closing the
lid, choosing Sleep, a critical battery, or a desktop on Linux without an idle
inhibitor. App versions before this change hold the blocker whenever the window is
open.

**Browser.** The only tool is the Screen Wake Lock (`navigator.wakeLock`, secure
context only). It keeps the screen, and so the computer, awake only while the tab is
visible. The browser releases it when the tab is hidden or minimized, and some
release it on battery saver. The page takes it again whenever it is visible. No web
API keeps a computer awake behind a hidden tab. When the lock is missing, refused,
or was lost while the tab was hidden, the ride shows "Keep this tab visible so your
computer stays awake, or use the desktop app." In a hidden tab, Bluetooth
notifications and the ride's 1 Hz clock (a worker timer, which browsers do not
throttle like page timers) keep recording. If the computer sleeps anyway, the
Bluetooth links drop and the recorder treats the silence as a gap: it is not ride
time, and no block advances through it.

## Run from source

Use Node.js 24 or later and pnpm 10.26.0. Run commands from `desktop/` so pnpm
uses the desktop lockfile.

```sh
pnpm install --frozen-lockfile
TEMPO_URL=https://tempo.example pnpm dev
```

In PowerShell, set `$env:TEMPO_URL = 'https://tempo.example'`, then run
`pnpm dev`. `TEMPO_URL` trusts the given origin for that app process and
prefills the start page unless a site is already saved. With neither, the start
page is prefilled with the production site from `defaultSite` in
`package.json`. Both production addresses are trusted for ride links.

The last site you opened, from the start page or a ride link, is saved as the
current site. Launching without a ride link then goes straight to that site's
Home; the start page appears only on first run. To switch sites, choose
**File → Change Tempo site…** (press Alt to show the hidden menu on Linux and
Windows). For a local Tempo instance in a source build, select
**Use http://localhost:3000**, then **Open Tempo**; packaged builds hide that
option. Chromium
requires HTTPS or a trustworthy local development origin such as localhost for
Web Bluetooth.

For a command-line deep-link check, run `pnpm dev 'tempo-ride://open?url=…'`
with the encoded URL. macOS needs a packaged app for the OS-level protocol
handoff. On Linux, the installed launcher passes links on the command line.
An already running copy receives the link through Electron's single-instance
handoff. Google and Strava require a site running the corresponding server
routes.

## Build installers

Run `pnpm test` from `desktop/`. On Windows, run `pnpm dist:win` for the
NSIS installer. On macOS, run `pnpm dist:mac` for both DMGs. On Linux x64, run
`pnpm dist:linux` for the AppImage and Debian package. The bundled fpm needs
`libcrypt.so.1`; if your distro lacks it (Arch), run
`gem install --user-install fpm erb` and the build script uses that fpm instead. Find the
installers in `desktop/dist/`. The icon source is `build/icon.svg`. The
1024 px PNG feeds the Windows and macOS builders, and `build/icons/` provides
the Linux sizes.

To release a build, set the version in `desktop/package.json` and the matching
`RIDE_DESKTOP_VERSION` in `lib/ride/launch.ts` (a test fails when they differ),
commit, and push only the tag first, such as `desktop-v0.1.0`. The workflow
tests all three platforms and publishes all five installers to a stable GitHub
Release marked as latest. Push `main` after the release finishes: the website
links to that exact tag, so deploying earlier gives 404 downloads meanwhile.

## Launch from the website

Use a user-initiated link. Build the ride URL on the same origin as the site
and encode the whole URL once.

```js
const ride = new URL(`/athlete/ride/${encodeURIComponent(sessionId)}`, location.origin)
launchLink.href = `tempo-ride://open?url=${encodeURIComponent(ride.href)}`
```

The app remembers trusted origins in `settings.json` in Electron's user data
folder. It sends links to other HTTP(S) origins to the system browser. The ride
page can detect the shell with `window.tempoDesktop?.isDesktop` and read its
`version`. Use `saveRecording(key, json)`, `listRecordings()`, and
`deleteRecording(key)` for crash recovery. Each save takes up to 20 MiB of
UTF-8 JSON. The ride page uses `tempo:ride:v1:<sessionId>` as its checkpoint key.
The store also accepts 1–120 character keys made of letters, digits,
underscores and hyphens.

Backups are scoped to the page's origin: they live in
`recordings/origins/<hex of origin>/`, and a page only lists, saves and deletes
its own origin's backups. A ride started against a local server never appears
on production, and the reverse. Backups written by 0.2.1 and earlier sit
directly in `recordings/` and record no origin. On first start, the app moves
them to the folder of the site saved in `settings.json` at that moment, which
is where they were most likely written. If no site is saved, or a file with the
same name already exists there, it moves them to `recordings/legacy/`, which no
origin lists. Recover those by hand. The app never deletes backup files during
this move.

## Bring in a YouTube video

Riders browse YouTube in their own browser, signed in there. The ride page's
**Open YouTube** button opens it, and `youtube.openBookmarkPage()` opens
`/athlete/ride/send` on the page's own origin in the system browser, where the
rider adds the **Send to Tempo** bookmark. When no ride tab in that browser
takes a sent video, the send window offers **Send to the desktop app**,
which opens `tempo-ride://video?v=<id>&t=<seconds>`. The app checks the link and
calls each `youtube.onVideo(callback)` listener on a trusted page with
`{ url, startSec }`. Once a callback returns, the preload confirms it
(`youtube:video-ack`); without that within 1.5 s the app says no ride is open.
Dropping or pasting a link on the ride screen also works.

The app has no YouTube window of its own: Google can refuse sign-in inside
embedded browsers. The only foreign page a ride may frame is the
youtube-nocookie player, and in the app the ride page loads no
YouTube script, so the rider uses the player's own controls. Versions
without `window.tempoDesktop.youtube` (0.2.2 and earlier) block that frame, so
the page offers **Open on YouTube** there instead.
