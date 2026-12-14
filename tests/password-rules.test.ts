import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newPasswordProblem } from '../lib/password-rules.ts';

test('new passwords require at least eight characters', () => {
  assert.equal(newPasswordProblem('a'.repeat(7)), 'Use at least 8 characters for your password.');
  assert.equal(newPasswordProblem('a'.repeat(8)), null);
});

test('new passwords allow at most 72 UTF-8 bytes', () => {
  const tooLong = 'That password is too long. Use a shorter one.';
  assert.equal(newPasswordProblem('a'.repeat(72)), null);
  assert.equal(newPasswordProblem('a'.repeat(73)), tooLong);
  assert.equal(newPasswordProblem('é'.repeat(36)), null);
  assert.equal(newPasswordProblem('é'.repeat(36) + 'a'), tooLong);
  assert.equal(newPasswordProblem('🚲'.repeat(18)), null);
  assert.equal(newPasswordProblem('🚲'.repeat(19)), tooLong);
});
