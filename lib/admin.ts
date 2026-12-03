/**
 * Admins are listed by email in ADMIN_EMAILS (comma-separated); there is no admin
 * flag in the database. Sign-up refuses these addresses, so each must belong to an
 * existing account or come from a Google sign-in.
 */
export function isAdminEmail(email: string | null | undefined, configured = process.env.ADMIN_EMAILS) {
  if (!email || !configured) return false;
  const normalized = email.trim().toLowerCase();
  return configured.split(',').some((entry) => entry.trim().toLowerCase() === normalized);
}
