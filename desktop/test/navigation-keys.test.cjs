const assert = require('node:assert/strict')
const test = require('node:test')
const { navigationKey } = require('../navigation-keys.cjs')

const key = (key, modifiers = {}) => ({ type: 'keyDown', key, alt: false, control: false, meta: false, shift: false, ...modifiers })

test('Alt+arrows and Alt+Home navigate on Windows and Linux', () => {
  assert.equal(navigationKey(key('ArrowLeft', { alt: true }), 'linux'), 'back')
  assert.equal(navigationKey(key('ArrowRight', { alt: true }), 'win32'), 'forward')
  assert.equal(navigationKey(key('Home', { alt: true }), 'linux'), 'home')
  assert.equal(navigationKey(key('ArrowLeft'), 'linux'), null)
  assert.equal(navigationKey(key('ArrowLeft', { alt: true, shift: true }), 'linux'), null)
  assert.equal(navigationKey({ ...key('ArrowLeft', { alt: true }), type: 'keyUp' }, 'linux'), null)
})

test('Cmd+[ and Cmd+] navigate on macOS, Cmd+Shift+H goes Home', () => {
  assert.equal(navigationKey(key('[', { meta: true }), 'darwin'), 'back')
  assert.equal(navigationKey(key(']', { meta: true }), 'darwin'), 'forward')
  assert.equal(navigationKey(key('H', { meta: true, shift: true }), 'darwin'), 'home')
  assert.equal(navigationKey(key('ArrowLeft', { alt: true }), 'darwin'), null)
})
