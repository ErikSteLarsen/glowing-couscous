const { parseWebUrl } = require('./urls.cjs')
const { parseUpdateChoices } = require('./updates.cjs')
const { defaultSite } = require('./package.json')

// The app is the website on the desktop, so it opens on the site's Home like a browser would.
const HOME_PATH = '/'
const DEFAULT_SITE = parseWebUrl(defaultSite)?.origin

const OLD_SITE = 'https://glowing-couscous-delta.vercel.app'

// A missing count means the backup check failed.
function startupSettings(settings, unsavedCount) {
  return settings.site === OLD_SITE && unsavedCount === 0
    ? rememberSite(settings, DEFAULT_SITE)
    : settings
}

const toOrigin = (value) => parseWebUrl(value)?.origin

/**
 * Normalizes saved settings: `site` is the last opened origin, `origins` the trusted extras, `update` the
 * answers to the update reminder.
 */
function parseSettings(saved) {
  const site = toOrigin(saved?.site)
  return {
    ...(site ? { site } : {}),
    origins: Array.isArray(saved?.origins) ? [...new Set(saved.origins.flatMap((value) => {
      const origin = toOrigin(value)
      return origin ? [origin] : []
    }))] : [],
    update: parseUpdateChoices(saved?.update)
  }
}

/** Settings after a site opened: it becomes the last used site and stays trusted. */
function rememberSite(settings, origin) {
  const origins = settings.origins.includes(origin) || settings.site === origin
    ? settings.origins
    : [...settings.origins, origin]
  return { ...settings, site: origin, origins }
}

/** Where a launch without a link goes: the saved site's Home, or null for the start page. */
function launchTarget(settings) {
  return settings.site ? new URL(HOME_PATH, settings.site) : null
}

/** The value the start page is prefilled with. */
function startPageSite({ settings, environmentOrigin, defaultSite = DEFAULT_SITE }) {
  return settings.site ?? environmentOrigin ?? defaultSite ?? ''
}

module.exports = { OLD_SITE, startupSettings, DEFAULT_SITE, HOME_PATH, launchTarget, parseSettings, rememberSite, startPageSite }
