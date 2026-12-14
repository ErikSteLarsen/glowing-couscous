export const NEW_PASSWORD_MIN_LENGTH = 8;
export const NEW_PASSWORD_HINT = `Use at least ${NEW_PASSWORD_MIN_LENGTH} characters.`;

const encoder = new TextEncoder();

/** bcrypt only reads the first 72 bytes of a password. */
export function newPasswordProblem(password: string): string | null {
  if (password.length < NEW_PASSWORD_MIN_LENGTH) return 'Use at least 8 characters for your password.';
  if (encoder.encode(password).byteLength > 72) return 'That password is too long. Use a shorter one.';
  return null;
}
