const { app, BrowserWindow, dialog, Menu, net, powerSaveBlocker, shell } = require('electron')
const { registerAppImage } = require('./linux-integration.cjs')
const { readFileSync, renameSync, writeFileSync } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { wireBluetooth } = require('./bluetooth.cjs')
const { openDesktopDialog } = require('./dialog.cjs')
const { DEFAULT_SITE, OLD_SITE, startupSettings, HOME_PATH, launchTarget, parseSettings, rememberSite, startPageSite } = require('./launch.cjs')
const { navigationKey } = require('./navigation-keys.cjs')
const { browserStartUrl, createOAuthFlows, parseAuthorizationRequest, parseOAuthReturnLink } = require('./oauth.cjs')
const { pageAfterOutage, siteAnswers, unsavedRides } = require('./offline.cjs')
const { createRecordingStore } = require('./recordings.cjs')
const { SCHEME, isTrustedWebUrl, isYouTubeEmbedUrl, parseRideLink, parseVideoLink, parseWebUrl } = require('./urls.cjs')
const { RELEASES_URL, answerReminder, fetchReleases, findUpdate, installerFor, shouldRemind } = require('./updates.cjs')
const { createRideAwake } = require('./ride-awake.cjs')
const { createVideoHandOff } = require('./video-hand-off.cjs')

const START_FILE = path.join(__dirname, 'ui', 'start.html')
const START_URL = pathToFileURL(START_FILE).href
const LINK_PREFIX = `${SCHEME}:`
const isLinux = process.platform === 'linux'
const RIDE_SIZE = [1200, 800]
const START_SIZE = [500, 400]
const RECONNECT_INTERVAL_MS = 5000
// Chromium's ERR_ABORTED: a navigation replaced by another one, not a failure.
const ABORTED = -3
const environmentOrigin = parseWebUrl(process.env.TEMPO_URL)?.origin
const trustedOrigins = new Set([DEFAULT_SITE, OLD_SITE])
if (environmentOrigin) trustedOrigins.add(environmentOrigin)
const releasesUrl = parseWebUrl(process.env.TEMPO_RELEASES_URL)?.href ?? RELEASES_URL
const UPDATE_CHECK_DELAY_MS = 5000
const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

let mainWindow
let settingsPath
let settings
let recordings
let pendingLink = Promise.resolve()
/** The start page has its small window, which grows when a site opens. */
let startSized = false
/** The page to open once its site answers again, while the start page says it can't be reached. */
let waitingFor = null
let reconnecting = null
let browserSignIn = null
let updateDialogOpen = false
let availableUpdate = null
const oauthFlows = createOAuthFlows()

function openExternal(value) {
  const url = parseWebUrl(value)
  if (url) shell.openExternal(url.href).catch(() => {})
}

const videoHandOff = createVideoHandOff({ getAppWindow: () => mainWindow, isTrusted })

function readSettings() {
  try {
    return parseSettings(JSON.parse(readFileSync(settingsPath, 'utf8')))
  } catch (error) {
    if (error.code === 'ENOENT') return parseSettings(undefined)
    throw error
  }
}

function saveSettings(nextSettings) {
  const temporary = settingsPath + '.tmp'
  writeFileSync(temporary, JSON.stringify(nextSettings), { mode: 0o600, flush: true })
  renameSync(temporary, settingsPath)
  settings = nextSettings
}

function isTrusted(url) {
  return isTrustedWebUrl(url, trustedOrigins)
}

function openSite(window, url) {
  if (!isTrusted(url.href) || window.isDestroyed()) return
  waitingFor = null
  if (startSized) {
    startSized = false
    window.setSize(...RIDE_SIZE)
    window.center()
  }
  window.loadURL(url.href).catch(() => {})
}

/** Opens a site the user chose and remembers it as the last used site. */
function openChosenSite(window, url) {
  trustedOrigins.add(url.origin)
  saveSettings(rememberSite(settings, url.origin))
  openSite(window, url)
}

/**
 * Opens a Google or Strava authorization page in the system browser and waits for the site to hand its
 * callback back through a tempo-ride://oauth link (see oauth.cjs).
 */
function startBrowserSignIn(window, request) {
  if (window.isDestroyed()) return
  closeBrowserSignIn()
  oauthFlows.start(request)
  const url = browserStartUrl(request).href
  const current = { window }
  browserSignIn = current
  current.dialog = openDesktopDialog(window, { mode: 'browser', provider: request.provider }, () => {
    clearTimeout(current.timer)
    if (browserSignIn !== current) return
    browserSignIn = null
    oauthFlows.cancel()
  }, (action) => {
    if (action === 'open-browser') openExternal(url)
  })
  current.timer = setTimeout(() => {
    oauthFlows.cancel()
    current.dialog.update({ mode: 'browser', provider: request.provider, expired: true })
  }, request.timeoutMs)
  openExternal(url)
}

function closeBrowserSignIn() {
  const current = browserSignIn
  browserSignIn = null
  oauthFlows.cancel()
  current?.dialog.cancel()
}

/** Checks GitHub Releases for a newer app. Automatic checks respect Later and Skip; the menu's check always answers. */
async function checkForUpdates({ manual = false } = {}) {
  const installer = installerFor({ platform: process.platform, arch: process.arch, appImage: process.env.APPIMAGE })
  if (!installer) {
    if (manual) showMessage('No installer for this system', 'Tempo has no installer for this computer.')
    return
  }
  try {
    availableUpdate = findUpdate(await fetchReleases(net.fetch, releasesUrl), { currentVersion: app.getVersion(), installer })
  } catch {
    if (manual) showMessage('Could not check for updates', 'Check your connection and try again.')
    return
  }
  if (!availableUpdate) {
    if (manual) showMessage('Tempo is up to date', `You have version ${app.getVersion()}.`)
    return
  }
  showAvailableUpdate(manual)
}

function showAvailableUpdate(manual = false) {
  const update = availableUpdate
  const window = mainWindow
  if (!update || !window || window.isDestroyed() || updateDialogOpen || browserSignIn) return
  if (!manual) {
    if (!shouldRemind(update, settings.update, Date.now())) return
    const page = parseWebUrl(window.webContents.getURL())
    if (page && (/^\/athlete\/(ride|live)(\/|$)/.test(page.pathname) || page.pathname.startsWith('/api/'))) return
  }

  updateDialogOpen = true
  openDesktopDialog(window, { mode: 'update', ...update }, (result) => {
    updateDialogOpen = false
    if (result === 'download') openExternal(update.downloadUrl)
    saveSettings({ ...settings, update: answerReminder(settings.update, update, result, Date.now()) })
  }, (action) => {
    if (action === 'notes') openExternal(update.notesUrl)
  })
}

function showMessage(message, detail) {
  const window = showMainWindow()
  openDesktopDialog(window, { mode: 'message', message, detail }, () => {})
}

function scheduleUpdateChecks() {
  // Source builds report the package version, so they check only from the menu unless a test release list is set.
  if (!app.isPackaged && releasesUrl === RELEASES_URL) return
  const check = () => checkForUpdates().catch(() => {})
  setTimeout(check, UPDATE_CHECK_DELAY_MS)
  setInterval(check, UPDATE_CHECK_INTERVAL_MS)
}

function showStartPage(window) {
  waitingFor = null
  startSized = true
  window.setSize(...START_SIZE)
  window.center()
  window.loadFile(START_FILE).catch(() => {})
}

/** Says the site can't be reached, keeping the window as it is, and opens `url` again when the site answers. */
function waitForSite(window, url) {
  waitingFor = pageAfterOutage(url)
  window.loadFile(START_FILE).catch(() => {})
  clearInterval(reconnecting)
  reconnecting = setInterval(() => reconnect(window), RECONNECT_INTERVAL_MS)
}

/** Opens the page that couldn't load if its site answers now. Resolves to false when it doesn't. */
async function reconnect(window) {
  const target = waitingFor
  if (!target || window.isDestroyed()) {
    clearInterval(reconnecting)
    return false
  }
  if (!await siteAnswers(window.webContents.session, target.origin)) return false
  // Another page may have opened while the site was asked.
  if (waitingFor === target && !window.isDestroyed()) openSite(window, target)
  return true
}

/**
 * Back, Forward and Home act on the site like a browser's buttons. History traversal skips the
 * navigation guard, so it moves to the nearest trusted page in that direction and passes over the local start page.
 */
function navigate(action) {
  const contents = mainWindow?.webContents
  if (!contents || !isTrusted(contents.getURL())) return
  if (action === 'home') {
    contents.loadURL(new URL(HOME_PATH, contents.getURL()).href).catch(() => {})
    return
  }
  const history = contents.navigationHistory
  const step = action === 'back' ? -1 : 1
  for (let index = history.getActiveIndex() + step; index >= 0 && index < history.length(); index += step) {
    if (isTrusted(history.getEntryAtIndex(index)?.url)) {
      history.goToIndex(index)
      return
    }
  }
}

function buildMenu() {
  const changeSite = {
    label: 'Change Tempo site…',
    click: () => showStartPage(showMainWindow())
  }
  const isMac = process.platform === 'darwin'
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'File', submenu: [changeSite, { type: 'separator' }, isMac ? { role: 'close' } : { role: 'quit' }] },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        ...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Go',
      submenu: [
        // The window's before-input-event handles these keys; the menu only shows them.
        { label: 'Back', accelerator: isMac ? 'Cmd+[' : 'Alt+Left', registerAccelerator: false, click: () => navigate('back') },
        { label: 'Forward', accelerator: isMac ? 'Cmd+]' : 'Alt+Right', registerAccelerator: false, click: () => navigate('forward') },
        { label: 'Home', accelerator: isMac ? 'Cmd+Shift+H' : 'Alt+Home', registerAccelerator: false, click: () => navigate('home') }
      ]
    },
    { role: 'windowMenu' },
    { role: 'help', submenu: [{ label: 'Check for updates…', click: () => checkForUpdates({ manual: true }) }] }
  ]))
}

function wireNavigation(window) {
  const contents = window.webContents
  function openTarget(value) {
    const webUrl = parseWebUrl(value)
    if (webUrl && !trustedOrigins.has(webUrl.origin)) {
      const currentUrl = contents.getURL()
      const signIn = isTrusted(currentUrl) ? parseAuthorizationRequest(webUrl.href, new URL(currentUrl)) : null
      if (signIn) setImmediate(() => startBrowserSignIn(window, signIn))
      else openExternal(webUrl.href)
      return
    }

    const target = webUrl ?? (isTrusted(contents.getURL()) ? parseRideLink(value) : null)
    if (target) setImmediate(() => openSite(window, target))
  }

  // The ride's YouTube view frames the privacy-enhanced player directly inside the trusted page.
  function isEmbeddedPlayer(event) {
    const parent = event.frame?.parent
    return !event.isMainFrame && parent != null &&
      parent.frameTreeNodeId === contents.mainFrame.frameTreeNodeId &&
      isTrusted(contents.getURL()) && isYouTubeEmbedUrl(event.url)
  }

  function guard(event) {
    if (isTrusted(event.url) || isEmbeddedPlayer(event)) return
    event.preventDefault()
    if (event.isMainFrame) openTarget(event.url)
  }

  contents.on('will-frame-navigate', guard)
  contents.on('will-redirect', guard)
  contents.on('will-attach-webview', (event) => event.preventDefault())
  contents.setWindowOpenHandler(({ url }) => {
    openTarget(url)
    return { action: 'deny' }
  })
}

function wirePermissions(contents) {
  // Bluetooth for trainers and fullscreen for the ride screen, only for the trusted page itself.
  function allowMainFrame(sender, permission, url, isMainFrame) {
    return sender === contents && (permission === 'bluetooth' || permission === 'fullscreen') && isMainFrame &&
      isTrusted(url) && isTrusted(contents.getURL())
  }

  contents.session.setPermissionCheckHandler((sender, permission, origin, details) =>
    allowMainFrame(sender, permission, origin, details.isMainFrame))
  contents.session.setPermissionRequestHandler((sender, permission, callback, details) => {
    callback(allowMainFrame(sender, permission, details.requestingUrl, details.isMainFrame))
  })
  // Electron currently routes Web Bluetooth through the chooser and pairing handler.
  contents.session.setDevicePermissionHandler(({ deviceType, origin }) =>
    deviceType === 'bluetooth' && isTrusted(origin))
}

function wireIpc(window) {
  const contents = window.webContents
  const ipc = contents.ipc

  function assertMainPage(event, isAllowed) {
    const frame = event.senderFrame
    if (!frame || frame !== contents.mainFrame || !isAllowed(frame.url)) {
      throw new Error('Tempo denied access to this page.')
    }
  }

  // Backups are scoped to the page's origin so one Tempo server never sees another's rides.
  const senderOrigin = (event) => new URL(event.senderFrame.url).origin
  const isStart = (url) => url === START_URL
  ipc.handle('setup:get', async (event) => {
    assertMainPage(event, isStart)
    const site = startPageSite({ settings, environmentOrigin })
    const origin = waitingFor?.origin
    const unsaved = origin ? unsavedRides(await recordings.list(origin).catch(() => [])) : 0
    return { site, offerLocalhost: !app.isPackaged, unreachable: origin ? { origin, unsaved } : null }
  })
  ipc.handle('setup:choose-site', (event) => {
    assertMainPage(event, isStart)
    showStartPage(window)
  })
  ipc.handle('setup:reconnect', (event) => {
    assertMainPage(event, isStart)
    return reconnect(window)
  })
  ipc.handle('setup:open-site', (event, value) => {
    assertMainPage(event, isStart)
    const url = parseWebUrl(value)
    if (!url) throw new Error('Enter a full Tempo site URL starting with https:// or http://.')

    openChosenSite(window, new URL(HOME_PATH, url.origin))
  })
  // The ride page reports when a ride runs; leaving or reloading the page ends it.
  const awake = createRideAwake({ powerSaveBlocker, contents })
  ipc.on('ride:awake', (event, active) => {
    try {
      assertMainPage(event, isTrusted)
    } catch {
      return
    }
    awake.set(active === true)
  })
  contents.on('did-navigate', () => awake.set(false))
  contents.on('render-process-gone', () => awake.set(false))
  window.on('closed', () => awake.set(false))
  ipc.handle('recording:save', (event, key, json) => {
    assertMainPage(event, isTrusted)
    return recordings.save(senderOrigin(event), key, json)
  })
  ipc.handle('recording:list', (event) => {
    assertMainPage(event, isTrusted)
    return recordings.list(senderOrigin(event))
  })
  ipc.handle('recording:delete', (event, key) => {
    assertMainPage(event, isTrusted)
    return recordings.delete(senderOrigin(event), key)
  })
  // The Send to Tempo bookmark is set up in the rider's own browser, where YouTube is signed in.
  ipc.handle('youtube:open-bookmark-page', (event) => {
    assertMainPage(event, isTrusted)
    openExternal(new URL('/athlete/ride/send', senderOrigin(event)).href)
  })
  // The ride page took the video of hand-off `id`.
  ipc.on('youtube:video-ack', (event, id) => {
    try {
      assertMainPage(event, isTrusted)
    } catch {
      return
    }
    if (Number.isSafeInteger(id)) videoHandOff.ack(id)
  })
}

function showMainWindow() {
  if (!mainWindow) {
    const home = launchTarget(settings)
    const [width, height] = home ? RIDE_SIZE : START_SIZE
    startSized = !home
    const window = new BrowserWindow({
      title: 'Tempo',
      width,
      height,
      minWidth: 400,
      minHeight: 300,
      autoHideMenuBar: true,
      backgroundColor: '#0e1010',
      ...(isLinux ? { icon: path.join(__dirname, 'build', 'icon.png') } : {}),
      webPreferences: {
        partition: 'persist:tempo-ride',
        preload: path.join(__dirname, 'preload.cjs'),
        additionalArguments: [`--tempo-desktop-version=${app.getVersion()}`],
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        devTools: !app.isPackaged
      }
    })
    mainWindow = window
    wireNavigation(window)
    wirePermissions(window.webContents)
    wireBluetooth(window, isTrusted)
    wireIpc(window)
    for (const event of ['did-navigate', 'did-navigate-in-page']) {
      window.webContents.on(event, () => showAvailableUpdate())
    }

    // Browser keys work wherever focus is, including inside the ride page.
    window.webContents.on('before-input-event', (event, input) => {
      const action = navigationKey(input, process.platform)
      if (!action) return
      event.preventDefault()
      navigate(action)
    })
    // Mouse back and forward buttons (Windows and Linux) and macOS three-finger swipes (when Trackpad allows them).
    window.on('app-command', (_event, command) => {
      if (command === 'browser-backward') navigate('back')
      if (command === 'browser-forward') navigate('forward')
    })
    window.on('swipe', (_event, direction) => {
      if (direction === 'right') navigate('back')
      if (direction === 'left') navigate('forward')
    })

    window.on('closed', () => {
      mainWindow = undefined
    })
    // A site that cannot load (offline, server down) leads to the start page, which waits for it, instead of a blank window.
    window.webContents.on('did-fail-load', (_event, code, _description, url, isMainFrame) => {
      const target = parseWebUrl(url)
      if (!isMainFrame || code === ABORTED || !target) return
      waitForSite(window, target)
    })
    if (home) window.loadURL(home.href).catch(() => {})
    else window.loadFile(START_FILE).catch(() => {})
  }

  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.focus()
  return mainWindow
}

async function openLink(value) {
  const window = showMainWindow()
  const video = parseVideoLink(value)
  if (video) {
    if (!await videoHandOff.send(video) && !window.isDestroyed()) {
      showMessage('No ride is open', 'Start your ride in Tempo, then send the video again.')
    }
    return
  }

  const oauthReturn = parseOAuthReturnLink(value)
  if (oauthReturn) {
    if (browserSignIn?.window !== window) return
    const callback = oauthFlows.take(oauthReturn)
    if (!callback) return
    closeBrowserSignIn()
    openSite(window, callback)
    return
  }

  const url = parseRideLink(value)
  if (!url) {
    showMessage('Could not open this link', 'Open the ride again from the Tempo website.')
    return
  }

  if (!isTrusted(url.href)) {
    const response = await new Promise((resolve) => {
      openDesktopDialog(window, { mode: 'trust', origin: url.origin }, resolve)
    })
    if (response !== 'confirm' || window.isDestroyed()) return
  }

  openChosenSite(window, url)
}

function findLink(argv) {
  return argv.find((argument) => argument.toLowerCase().startsWith(LINK_PREFIX))
}

function start(startupLink) {
  function enqueueLink(link) {
    pendingLink = pendingLink.then(() => openLink(link)).catch((error) => {
      dialog.showErrorBox('Tempo', error.message)
    })
  }

  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (!settings) startupLink = url
    else enqueueLink(url)
  })
  app.on('second-instance', (_event, argv, _cwd, data) => {
    const link = data?.link ?? findLink(argv)
    if (!settings) startupLink = link ?? startupLink
    else if (link) enqueueLink(link)
    else showMainWindow()
  })
  app.on('activate', () => {
    if (settings) showMainWindow()
  })
  let flushingRecordings = false
  let recordingsFlushed = false
  app.on('will-quit', (event) => {
    if (!recordings || recordingsFlushed) return
    event.preventDefault()
    if (flushingRecordings) return
    flushingRecordings = true
    void recordings.flush().then(() => {
      recordingsFlushed = true
      // Electron ignores a quit made while will-quit is still being handled, which left the app running without a window.
      setImmediate(() => app.quit())
    })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })

  if (process.defaultApp && !isLinux) {
    app.setAsDefaultProtocolClient(SCHEME, process.execPath, [app.getAppPath()])
  } else if (!isLinux) {
    app.setAsDefaultProtocolClient(SCHEME)
  }

  app.whenReady().then(async () => {
    const userData = app.getPath('userData')
    settingsPath = path.join(userData, 'settings.json')
    const saved = readSettings()
    recordings = createRecordingStore(path.join(userData, 'recordings'))
    // Keep incoming links queued until legacy backups and the startup site are resolved.
    let unsavedCount
    try {
      await recordings.migrateLegacy(saved.site)
      if (saved.site === OLD_SITE) unsavedCount = unsavedRides(await recordings.list(OLD_SITE))
    } catch {
      // Retry on the next launch with the original site.
    }
    settings = saved
    const next = startupSettings(saved, unsavedCount)
    if (next !== saved) saveSettings(next)
    if (settings.site) trustedOrigins.add(settings.site)
    for (const origin of settings.origins) trustedOrigins.add(origin)
    buildMenu()
    if (isLinux) {
      registerAppImage({ iconPath: path.join(__dirname, 'build', 'icon.png') }).catch(() => {})
    }
    if (startupLink) enqueueLink(startupLink)
    else showMainWindow()
    scheduleUpdateChecks()
  }).catch((error) => {
    dialog.showErrorBox('Tempo', error.message)
    app.quit()
  })
}

app.setName('Tempo')
// Versions up to 0.3.0 were called Tempo Ride. Keep their folder so settings, sign-ins and ride backups carry over.
app.setPath('userData', path.join(app.getPath('appData'), 'Tempo Ride'))
if (isLinux) {
  const features = app.commandLine.getSwitchValue('enable-features')
  app.commandLine.appendSwitch('enable-features', [features, 'WebBluetooth'].filter(Boolean).join(','))
}

const link = findLink(process.argv)
if (app.requestSingleInstanceLock({ link: link ?? null })) start(link)
else app.quit()
