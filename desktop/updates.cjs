const { parseWebUrl } = require('./urls.cjs')

const REPOSITORY = 'ErikSteLarsen/glowing-couscous'
const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases?per_page=30`
const RELEASES_WEB = `https://github.com/${REPOSITORY}/releases`
const TAG = /^desktop-v(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/
const VERSION = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/
const REMIND_LATER_MS = 24 * 60 * 60 * 1000

function versionParts(value, pattern = VERSION) {
  const match = typeof value === 'string' ? pattern.exec(value) : null
  return match ? match.slice(1).map(Number) : null
}

function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index]
  }
  return 0
}

/** The installer this copy of the app should update with, and which steps to show for it. */
function installerFor({ platform, arch, appImage }) {
  if (platform === 'win32' && arch === 'x64') return { kind: 'windows', asset: 'TempoBuilder-Windows-Setup.exe' }
  if (platform === 'darwin' && ['arm64', 'x64'].includes(arch)) return { kind: 'mac', asset: `TempoBuilder-macOS-${arch}.dmg` }
  if (platform === 'linux' && arch === 'x64') {
    return appImage
      ? { kind: 'appimage', asset: 'TempoBuilder-Linux.AppImage' }
      : { kind: 'deb', asset: 'TempoBuilder-Linux.deb' }
  }
  return null
}

/**
 * The newest published desktop release (tags `desktop-vX.Y.Z`) newer than `currentVersion`, with the
 * installer for this system, or null. Drafts, prereleases and releases without that installer are skipped.
 */
function findUpdate(releases, { currentVersion, installer }) {
  const current = versionParts(currentVersion)
  if (!Array.isArray(releases) || !current || !installer) return null

  let newest = null
  for (const release of releases) {
    const parts = versionParts(release?.tag_name, TAG)
    if (!parts || release.draft || release.prerelease || compareVersions(parts, current) <= 0) continue
    if (newest && compareVersions(parts, newest.parts) <= 0) continue

    const asset = Array.isArray(release.assets) ? release.assets.find((item) => item?.name === installer.asset) : null
    const download = parseWebUrl(asset?.browser_download_url)
    const notes = parseWebUrl(release.html_url)
    if (download?.href === `${RELEASES_WEB}/download/${release.tag_name}/${installer.asset}` &&
        notes?.href === `${RELEASES_WEB}/tag/${release.tag_name}`) {
      newest = { parts, download, notes }
    }
  }
  if (!newest) return null
  return {
    version: newest.parts.join('.'),
    currentVersion,
    kind: installer.kind,
    asset: installer.asset,
    downloadUrl: newest.download.href,
    notesUrl: newest.notes.href
  }
}

/** Saved update choices: a skipped version and a time before which the reminder stays quiet. */
function parseUpdateChoices(saved) {
  return {
    ...(versionParts(saved?.skipped) ? { skipped: saved.skipped } : {}),
    ...(Number.isSafeInteger(saved?.remindAfter) && saved.remindAfter > 0 ? { remindAfter: saved.remindAfter } : {})
  }
}

/** Whether an automatic check should show `update`; a check from the menu always shows it. */
function shouldRemind(update, choices, now) {
  return Boolean(update) && choices.skipped !== update.version && !(choices.remindAfter > now)
}

/** The choices after the user answered the reminder for `update`: Download and Later both wait a day. */
function answerReminder(choices, update, answer, now) {
  if (answer === 'skip') return { skipped: update.version }
  return { ...choices, remindAfter: now + REMIND_LATER_MS }
}

/** Fetches the release list. The URL can be replaced for testing with TEMPOBUILDER_RELEASES_URL. */
async function fetchReleases(fetch, url = RELEASES_URL) {
  const response = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'TempoBuilder-desktop' },
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) throw new Error(`The release check failed (HTTP ${response.status}).`)
  const releases = await response.json()
  if (!Array.isArray(releases)) throw new Error('GitHub did not return a release list.')
  return releases
}

module.exports = {
  REMIND_LATER_MS,
  RELEASES_URL,
  answerReminder,
  fetchReleases,
  findUpdate,
  installerFor,
  parseUpdateChoices,
  shouldRemind
}
