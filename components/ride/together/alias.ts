import { parseTogetherSettings } from '../../../lib/ride-together/settings.ts';

/** The account's first name, when it can be a name others see; only ever a suggestion the rider reads before saving. */
export function suggestedAlias(accountName: string): string {
  const first = accountName.trim().split(/\s+/)[0] ?? '';
  return parseTogetherSettings({ enabled: true, alias: first, sharePower: false })?.alias ?? '';
}
