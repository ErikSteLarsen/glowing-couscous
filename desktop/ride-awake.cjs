/**
 * Keeps the computer and display awake while the ride page says a ride is running, including when the window is
 * minimized or hidden. `prevent-display-sleep` also stops the system sleeping. The page's timers keep full speed in
 * the background for the same stretch. Everything returns to normal when the ride ends, the page leaves or the
 * window closes.
 */
function createRideAwake({ powerSaveBlocker, contents }) {
  let blocker = null

  function set(active) {
    if (active && blocker === null) {
      blocker = powerSaveBlocker.start('prevent-display-sleep')
      if (!contents.isDestroyed()) contents.setBackgroundThrottling(false)
    } else if (!active && blocker !== null) {
      if (powerSaveBlocker.isStarted(blocker)) powerSaveBlocker.stop(blocker)
      blocker = null
      if (!contents.isDestroyed()) contents.setBackgroundThrottling(true)
    }
  }

  return { set, isActive: () => blocker !== null }
}

module.exports = { createRideAwake }
