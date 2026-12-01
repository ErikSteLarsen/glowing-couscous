/** Sign-up rules for a new password: bcrypt only reads the first 72 bytes. */
export function newPasswordProblem(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters for your password.';
  if (Buffer.byteLength(password, 'utf8') > 72) return 'That password is too long. Use a shorter one.';
  return null;
}
