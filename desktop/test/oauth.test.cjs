const { createHash } = require('node:crypto')
const assert = require('node:assert/strict')
const test = require('node:test')
const { browserStartUrl, createOAuthFlows, parseAuthorizationRequest, parseOAuthReturnLink } = require('../oauth.cjs')

const SITE = 'https://tempobuilder.example'
const site = new URL(SITE)

function googleUrl(params = {}) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: 'id', response_type: 'code', state: 'state-1',
    redirect_uri: `${SITE}/api/auth/callback/google`, code_challenge: 'c', ...params
  }).toString()
  return url.href
}

test('recognizes Google and Strava authorization pages that return to a trusted site', () => {
  const google = parseAuthorizationRequest(googleUrl(), site)
  assert.equal(google.provider, 'Google')
  assert.equal(google.state, 'state-1')
  assert.equal(google.redirectUri.href, `${SITE}/api/auth/callback/google`)

  const strava = new URL('https://www.strava.com/oauth/authorize')
  strava.search = new URLSearchParams({ state: 'abc.7', redirect_uri: `${SITE}/api/strava/callback` }).toString()
  assert.equal(parseAuthorizationRequest(strava.href, site).provider, 'Strava')
})

test('ignores other pages and authorization requests it cannot match back', () => {
  for (const value of [
    'https://accounts.google.com/signin',
    'https://www.strava.com/login',
    'https://evil.example/o/oauth2/v2/auth?state=x&redirect_uri=' + encodeURIComponent(`${SITE}/cb`),
    googleUrl({ state: '' }),
    googleUrl({ redirect_uri: 'https://evil.example/api/auth/callback/google' }),
    googleUrl({ redirect_uri: `${SITE}/api/auth/callback/google?x=1` }),
    googleUrl() + '&state=other',
    null
  ]) {
    assert.equal(parseAuthorizationRequest(value, site), null, String(value))
  }
})

test('starts the browser on the site page that marks it as finishing for the app', () => {
  const request = parseAuthorizationRequest(googleUrl(), site)
  const start = browserStartUrl(request)
  assert.equal(start.origin + start.pathname, `${SITE}/api/desktop/oauth`)
  assert.equal(start.searchParams.get('to'), googleUrl())
})

const flow = createHash('sha256').update('state-1').digest('base64url')
const callback = new URL(`${SITE}/api/auth/callback/google?desktop_receipt=${'t'.repeat(64)}`)
const makeLink = (url) => 'tempo-ride://oauth?' + new URLSearchParams({ url, flow })

test('reads an opaque receipt from a tempo-ride://oauth link', () => {
  assert.deepEqual(parseOAuthReturnLink(makeLink(callback)), { callback, flow })
  assert.deepEqual(parseOAuthReturnLink(makeLink(callback).replace('oauth?', 'oauth/?')), { callback, flow })
  for (const value of [
    makeLink(callback).replace('://oauth', '://open'),
    makeLink(callback).replace('://oauth', '://oauth/x'),
    makeLink(callback) + '&x=1',
    makeLink('javascript:alert(1)'),
    makeLink(`${SITE}/api/auth/callback/google?code=secret&state=state-1`),
    'tempo-ride://oauth'
  ]) {
    assert.equal(parseOAuthReturnLink(value), null, value)
  }
})

test('accepts a receipt only for a pending flow on the expected origin and path', () => {
  let time = 0
  const flows = createOAuthFlows({ now: () => time })
  const request = parseAuthorizationRequest(googleUrl(), site)
  const matching = { callback, flow }

  assert.equal(flows.take(matching), null)
  flows.start(request)
  assert.equal(flows.take({ ...matching, flow: 'other' }), null)
  assert.equal(flows.take({ ...matching, callback: new URL('/api/strava/callback', SITE) }), null)
  assert.equal(flows.take({ ...matching, callback: new URL(callback.pathname, 'https://other.example') }), null)
  assert.equal(flows.take(matching), callback)
  assert.equal(flows.take(matching), null)

  flows.start(request)
  flows.cancel()
  assert.equal(flows.take(matching), null)

  flows.start(request)
  time = request.timeoutMs
  assert.equal(flows.take(matching), null)
})
