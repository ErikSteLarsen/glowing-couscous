const assert = require('node:assert/strict')
const test = require('node:test')
const { createRideAwake } = require('../ride-awake.cjs')

function fakes() {
  const started = new Set()
  let next = 1
  const throttling = []
  const powerSaveBlocker = {
    start: (type) => {
      assert.equal(type, 'prevent-display-sleep')
      started.add(next)
      return next++
    },
    stop: (id) => started.delete(id),
    isStarted: (id) => started.has(id)
  }
  const contents = { isDestroyed: () => false, setBackgroundThrottling: (value) => throttling.push(value) }
  return { started, throttling, awake: createRideAwake({ powerSaveBlocker, contents }) }
}

test('a running ride holds one blocker and unthrottled timers until it ends', () => {
  const { started, throttling, awake } = fakes()
  assert.equal(started.size, 0)
  awake.set(true)
  awake.set(true)
  assert.equal(started.size, 1)
  assert.deepEqual(throttling, [false])
  awake.set(false)
  awake.set(false)
  assert.equal(started.size, 0)
  assert.deepEqual(throttling, [false, true])
  assert.equal(awake.isActive(), false)
})
