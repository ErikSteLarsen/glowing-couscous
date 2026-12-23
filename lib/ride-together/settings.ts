/** What a rider chose about riding with others. Off until they turn it on. */
export type TogetherSettings = {
  enabled: boolean;
  /** The name other riders see. Never taken from the account. */
  alias: string;
  sharePower: boolean;
};

export const TOGETHER_OFF: TogetherSettings = { enabled: false, alias: '', sharePower: false };
export const ALIAS_MAX = 20;
export const ALIAS_HINT = `Use 2–${ALIAS_MAX} letters, numbers or spaces.`;

const ALIAS = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’-]*[\p{L}\p{M}\p{N}.]$/u;

export function parseTogetherSettings(value: unknown): TogetherSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const { enabled, alias, sharePower } = value as Record<string, unknown>;
  if (typeof enabled !== 'boolean' || typeof sharePower !== 'boolean' || typeof alias !== 'string') return null;
  const name = alias.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (name.length > ALIAS_MAX || (name ? !ALIAS.test(name) : enabled)) return null;
  return { enabled, alias: name, sharePower };
}
