const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const test = require('node:test')
const { pageAfterOutage, siteAnswers, unsavedRides } = require('../offline.cjs')

const SITE = 'https://tempobuilder.example'
const ride = (key, startedAtMs, timerSec) => ({ key, json: JSON.stringify({ recording: { startedAtMs, timerSec, status: 'finished' } }) })
const receipt = (key, startedAtMs, timerSec) => ({ key: `${key}-saved`, json: JSON.stringify({ startedAtMs, timerSec, savedSessionId: 4 }) })

test('opens the page that failed again, and Home instead of an API step', () => {
  const page = new URL('/athlete/ride/free?resume=1', SITE)
  assert.equal(pageAfterOutage(page).href, page.href)
  assert.equal(pageAfterOutage(new URL('/api/strava/callback?desktop_receipt=x', SITE)).href, `${SITE}/`)
})

test('counts rides that TempoBuilder has not confirmed as saved', () => {
  assert.equal(unsavedRides([]), 0)
  assert.equal(unsavedRides([ride('a', 1, 60), ride('b', 2, 60), receipt('b', 2, 60)]), 1)
  // A receipt for an earlier ride, or a shorter copy of this one, says nothing about these seconds.
  assert.equal(unsavedRides([ride('a', 5, 60), receipt('a', 1, 60)]), 1)
  assert.equal(unsavedRides([ride('a', 5, 60), receipt('a', 5, 30)]), 1)
  assert.equal(unsavedRides([ride('a', 5, 0), { key: 'broken', json: '{' }, { key: 'null', json: 'null' }]), 0)
})

test('knows the website\'s name for a save receipt', () => {
  const source = readFileSync(path.join(__dirname, '..', '..', 'lib', 'ride', 'checkpoint-db.ts'), 'utf8')
  assert.match(source, /receiptSuffix = '-saved'/)
})

test('a site answers with any response, and not when the request fails', async () => {
  const asked = []
  const session = (fetch) => ({ fetch: async (...args) => { asked.push(args); return fetch() } })
  assert.equal(await siteAnswers(session(() => ({ ok: false, status: 503 })), SITE), true)
  assert.equal(await siteAnswers(session(() => { throw new Error('net::ERR_INTERNET_DISCONNECTED') }), SITE), false)
  assert.equal(asked[0][0], `${SITE}/icon-192.png`)
  assert.equal(asked[0][1].cache, 'no-store')
})
