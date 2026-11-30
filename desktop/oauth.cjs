const { createHash } = require('node:crypto')
const { SCHEME, parseWebUrl } = require('./urls.cjs')

// Google refuses sign-in inside embedded windows, and Strava may hand its own sign-in to Google, so these
// pages open in the system browser. The site sends the browser's callback back through a tempo-ride://oauth
// link, and the app finishes it in its own window, where the flow's state and PKCE cookies live.
const PROVIDERS = [
  { name: 'Google', origin: 'https://accounts.google.com', paths: ['/o/oauth2/v2/auth', '/o/oauth2/auth'], callback: '/api/auth/callback/google', timeoutMs: 15 * 60 * 1000 },
  { name: 'Strava', origin: 'https://www.strava.com', paths: ['/oauth/authorize'], callback: '/api/strava/callback', timeoutMs: 10 * 60 * 1000 }
]

/** The provider, state and redirect URI of a Google or Strava authorization page that returns to `isTrusted`. */
function parseAuthorizationRequest(value, site) {
  const url = parseWebUrl(value)
  const provider = url && PROVIDERS.find(({ origin, paths }) => url.origin === origin && paths.includes(url.pathname))
  if (!provider) return null

  const params = url.searchParams
  const state = params.get('state')
  const redirectUri = parseWebUrl(params.get('redirect_uri'))
  if (params.getAll('state').length !== 1 || !state || params.getAll('redirect_uri').length !== 1 ||
      !redirectUri || redirectUri.origin !== site.origin || redirectUri.pathname !== provider.callback ||
      redirectUri.search || redirectUri.hash) {
    return null
  }
  return { provider: provider.name, url, state, redirectUri, timeoutMs: provider.timeoutMs }
}

/** The callback URL in a `tempo-ride://oauth?url=<callback>` link, or null. */
function parseOAuthReturnLink(value) {
  if (typeof value !== 'string') return null
  const link = URL.parse(value)
  if (!link || link.protocol !== `${SCHEME}:` || link.host !== 'oauth' || !['', '/'].includes(link.pathname) ||
      link.username || link.password || link.hash || link.searchParams.size !== 2) {
    return null
  }
  const callback = parseWebUrl(link.searchParams.get('url'))
  const flow = link.searchParams.get('flow')
  const receipt = callback?.searchParams.get('desktop_receipt')
  if (!callback || callback.hash || !PROVIDERS.some(({ callback: path }) => path === callback.pathname) ||
      !/^[\w-]{43}$/.test(flow ?? '') || callback.searchParams.size !== 1 ||
      !/^[\w-]{39,16384}$/.test(receipt ?? '')) return null
  return { callback, flow }
}

/** The site page that marks the browser as finishing for the app, then continues to the provider. */
function browserStartUrl(request) {
  const start = new URL('/api/desktop/oauth', request.redirectUri.origin)
  start.searchParams.set('to', request.url.href)
  return start
}

/** Sign-ins the app started in the browser, matched by state when the browser hands them back. */
function createOAuthFlows({ now = Date.now } = {}) {
  let pending

  return {
    start(request) {
      pending = {
        ...request,
        flow: createHash('sha256').update(request.state).digest('base64url'),
        expires: now() + request.timeoutMs
      }
    },
    cancel() {
      pending = undefined
    },
    /** Takes the started flow a callback URL completes, or null when the app didn't start it. */
    take({ callback, flow }) {
      if (!pending || now() >= pending.expires || flow !== pending.flow ||
          callback.origin !== pending.redirectUri.origin || callback.pathname !== pending.redirectUri.pathname) {
        return null
      }
      pending = undefined
      return callback
    }
  }
}

module.exports = { browserStartUrl, createOAuthFlows, parseAuthorizationRequest, parseOAuthReturnLink }
