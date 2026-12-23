const assert = require('node:assert/strict')
const test = require('node:test')
const { DEFAULT_SITE, startupSettings, launchTarget, parseSettings, rememberSite, startPageSite } = require('../launch.cjs')

test('normalizes saved settings to origins', () => {
  assert.deepEqual(parseSettings(undefined), { origins: [], update: {} })
  assert.deepEqual(parseSettings({ site: 'ftp://x', origins: 'nope', update: 'x' }), { origins: [], update: {} })
  assert.deepEqual(parseSettings({
    site: 'https://tempo.example/athlete/ride',
    origins: ['http://localhost:3000/x', 'javascript:alert(1)', 'http://localhost:3000']
  }), { site: 'https://tempo.example', origins: ['http://localhost:3000'], update: {} })
  assert.deepEqual(parseSettings({ update: { skipped: '0.5.0', remindAfter: 1700000000000 } }).update,
    { skipped: '0.5.0', remindAfter: 1700000000000 })
  assert.deepEqual(parseSettings({ update: { skipped: 'v1', remindAfter: -1 } }).update, {})
})

test('a deep-linked site becomes the last used site and stays trusted', () => {
  const first = rememberSite({ origins: [] }, 'https://tempo.example')
  assert.deepEqual(first, { site: 'https://tempo.example', origins: ['https://tempo.example'] })
  const second = rememberSite(first, 'http://localhost:3001')
  assert.deepEqual(second, {
    site: 'http://localhost:3001',
    origins: ['https://tempo.example', 'http://localhost:3001']
  })
  assert.deepEqual(rememberSite(second, 'https://tempo.example').origins, second.origins)
  assert.deepEqual(rememberSite({ site: 'https://a.example', origins: [] }, 'https://a.example').origins, [])
})

test('a plain launch opens the saved site Home, else the start page', () => {
  assert.equal(launchTarget({ origins: [] }), null)
  assert.equal(launchTarget({ site: 'https://tempo.example', origins: [] }).href,
    'https://tempo.example/')
})

test('prefills the start page with saved site, then TEMPO_URL, then the default', () => {
  const settings = { origins: [] }
  assert.equal(startPageSite({ settings: { site: 'https://a.example', origins: [] }, environmentOrigin: 'http://localhost:3001' }), 'https://a.example')
  assert.equal(startPageSite({ settings, environmentOrigin: 'http://localhost:3001' }), 'http://localhost:3001')
  assert.equal(startPageSite({ settings }), DEFAULT_SITE)
  assert.equal(startPageSite({ settings, defaultSite: null }), '')
  assert.equal(DEFAULT_SITE, 'https://www.temporide.app')
})

test('moves the old site only after a successful check with no unsaved rides', () => {
  const saved = parseSettings({ site: 'https://glowing-couscous-delta.vercel.app' })
  assert.equal(startupSettings(saved, 0).site, DEFAULT_SITE)
  assert.equal(startupSettings(saved, 1), saved)
  assert.equal(startupSettings(saved, undefined), saved)
})

test('startup leaves other sites and first-run settings alone', () => {
  for (const site of [DEFAULT_SITE, 'http://localhost:3000', 'https://tempo.example', undefined]) {
    const saved = parseSettings({ site })
    assert.equal(startupSettings(saved, 0), saved)
  }
})
