const SUPPORT_EMAIL = 'erikstelarsen@outlook.com';

export function SupportEmail() {
  return <a href={`mailto:${SUPPORT_EMAIL}`} className="font-medium text-[var(--brand)] underline underline-offset-4 hover:decoration-2">{SUPPORT_EMAIL}</a>;
}
