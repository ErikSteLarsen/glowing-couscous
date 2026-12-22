const { HOME_PATH } = require('./launch.cjs')

// `receiptSuffix` in lib/ride/checkpoint-db.ts: the note that a ride was saved, kept beside its backup.
const RECEIPT_SUFFIX = '-saved'
const ANSWER_TIMEOUT_MS = 8000

/** The page to open when the site is back: the one that failed, or Home for an API step that can't be repeated. */
function pageAfterOutage(url) {
  return url.pathname.startsWith('/api/') ? new URL(HOME_PATH, url.origin) : url
}

/** Whether the site gives any answer. Asks for a small static file, so waiting costs the server next to nothing. */
async function siteAnswers(session, origin) {
  try {
    await session.fetch(new URL('/icon-192.png', origin).href, {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS)
    })
    return true
  } catch {
    return false
  }
}

/** How many backups hold a ride that TempoBuilder hasn't confirmed as saved. */
function unsavedRides(backups) {
  const contents = new Map(backups.map(({ key, json }) => {
    try {
      return [key, JSON.parse(json)]
    } catch {
      return [key, null]
    }
  }))
  let count = 0
  for (const [key, value] of contents) {
    const ride = value?.recording
    if (!ride?.timerSec) continue
    const receipt = contents.get(key + RECEIPT_SUFFIX)
    if (receipt?.startedAtMs !== ride.startedAtMs || receipt.timerSec < ride.timerSec) count += 1
  }
  return count
}

module.exports = { pageAfterOutage, siteAnswers, unsavedRides }
