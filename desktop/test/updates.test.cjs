const assert = require('node:assert/strict')
const test = require('node:test')
const { REMIND_LATER_MS, answerReminder, findUpdate, installerFor, shouldRemind } = require('../updates.cjs')

const linux = installerFor({ platform: 'linux', arch: 'x64', appImage: '/home/me/Applications/TempoBuilder.AppImage' })

function release(version, extra = {}) {
  const tag = `desktop-v${version}`
  return {
    tag_name: tag,
    draft: false,
    prerelease: false,
    html_url: `https://github.com/ErikSteLarsen/glowing-couscous/releases/tag/${tag}`,
    assets: ['TempoBuilder-Linux.AppImage', 'TempoBuilder-Linux.deb', 'TempoBuilder-macOS-arm64.dmg']
      .map((name) => ({ name, browser_download_url: `https://github.com/ErikSteLarsen/glowing-couscous/releases/download/${tag}/${name}` })),
    ...extra
  }
}

test('picks the installer for each system', () => {
  assert.deepEqual(installerFor({ platform: 'win32', arch: 'x64' }), { kind: 'windows', asset: 'TempoBuilder-Windows-Setup.exe' })
  assert.equal(installerFor({ platform: 'darwin', arch: 'arm64' }).asset, 'TempoBuilder-macOS-arm64.dmg')
  assert.equal(installerFor({ platform: 'darwin', arch: 'x64' }).asset, 'TempoBuilder-macOS-x64.dmg')
  assert.equal(linux.kind, 'appimage')
  assert.deepEqual(installerFor({ platform: 'linux', arch: 'x64' }), { kind: 'deb', asset: 'TempoBuilder-Linux.deb' })
  assert.equal(installerFor({ platform: 'freebsd', arch: 'x64' }), null)
})

test('finds the newest published desktop release newer than this version', () => {
  const update = findUpdate([
    release('0.4.0'),
    release('0.10.0', { draft: true }),
    release('0.9.0', { prerelease: true }),
    { tag_name: 'v9.0.0', assets: [] },
    release('0.5.1'),
    release('0.5.0')
  ], { currentVersion: '0.4.0', installer: linux })
  assert.deepEqual(update, {
    version: '0.5.1',
    currentVersion: '0.4.0',
    kind: 'appimage',
    asset: 'TempoBuilder-Linux.AppImage',
    downloadUrl: 'https://github.com/ErikSteLarsen/glowing-couscous/releases/download/desktop-v0.5.1/TempoBuilder-Linux.AppImage',
    notesUrl: 'https://github.com/ErikSteLarsen/glowing-couscous/releases/tag/desktop-v0.5.1'
  })
})

test('reports no update when current, malformed or missing this installer', () => {
  const options = { currentVersion: '0.5.0', installer: linux }
  assert.equal(findUpdate([release('0.5.0'), release('0.4.9')], options), null)
  assert.equal(findUpdate({ message: 'rate limited' }, options), null)
  assert.equal(findUpdate([release('0.6.0', { assets: [] })], options), null)
  assert.equal(findUpdate([release('0.6.0', { html_url: 'javascript:x' })], options), null)
  assert.equal(findUpdate([release('0.6.0')], { currentVersion: 'dev', installer: linux }), null)
  assert.equal(findUpdate([release('0.6.0')], { ...options, installer: installerFor({ platform: 'win32', arch: 'x64' }) }), null)
  assert.equal(findUpdate([release('0.6.0')], options).version, '0.6.0')
})

test('remind later waits a day, skip hides only that version', () => {
  const update = { version: '0.5.0' }
  const now = 1_000_000
  assert.equal(shouldRemind(update, {}, now), true)
  assert.equal(shouldRemind(null, {}, now), false)

  const later = answerReminder({}, update, 'later', now)
  assert.deepEqual(later, { remindAfter: now + REMIND_LATER_MS })
  assert.equal(shouldRemind(update, later, now + REMIND_LATER_MS - 1), false)
  assert.equal(shouldRemind(update, later, now + REMIND_LATER_MS), true)

  const skipped = answerReminder(later, update, 'skip', now)
  assert.deepEqual(skipped, { skipped: '0.5.0' })
  assert.equal(shouldRemind(update, skipped, now), false)
  assert.equal(shouldRemind({ version: '0.5.1' }, skipped, now), true)

  assert.deepEqual(answerReminder({ skipped: '0.4.9', remindAfter: 5 }, update, 'download', now),
    { skipped: '0.4.9', remindAfter: now + REMIND_LATER_MS })
})
