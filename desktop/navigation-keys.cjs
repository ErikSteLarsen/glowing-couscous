/** The browser shortcut for Back, Forward or Home in a `before-input-event` input, or null. */
function navigationKey(input, platform) {
  if (input.type !== 'keyDown') return null
  if (platform === 'darwin') {
    if (!input.meta || input.alt || input.control) return null
    if (input.key === '[') return 'back'
    if (input.key === ']') return 'forward'
    if (input.shift && input.key.toLowerCase() === 'h') return 'home'
    return null
  }
  if (!input.alt || input.control || input.meta || input.shift) return null
  return { ArrowLeft: 'back', ArrowRight: 'forward', Home: 'home' }[input.key] ?? null
}

module.exports = { navigationKey }
