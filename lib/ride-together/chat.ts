/** Text chat in a course room: what the app and the service agree on. Nothing is ever stored. */

/** The longest message, in code points. */
export const CHAT_MAX = 140;
/** How many messages a room and a ride remember. */
export const CHAT_KEPT = 50;
/** How long a message counts as being said by its rider. */
export const SAYING_MS = 8000;

/** A surrogate without its other half: with the `u` flag, whole pairs don't match. */
const LONE = /[\uD800-\uDFFF]/gu;
const BREAKS = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;
/** Bidi controls and zero-width characters. Not U+200D, which joins emoji. */
const HIDDEN = /[\u00AD\u061C\u180E\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const INVISIBLE = /^[\s\p{Default_Ignorable_Code_Point}]*$/u;

/** The text as it may be shown, on one line; empty when there is nothing to see. */
export function cleanChat(text: string): string {
  const line = text.replace(LONE, '').replace(BREAKS, ' ').replace(HIDDEN, '').replace(/\s+/g, ' ').trim();
  const cut = Array.from(line).slice(0, CHAT_MAX).join('').trimEnd();
  return INVISIBLE.test(cut) ? '' : cut;
}

/** `burst` messages at once, then one more every `perMs`. */
export function chatBudget(burst: number, perMs: number) {
  let left = burst;
  let at: number | null = null;
  return {
    take(now: number): boolean {
      if (at !== null) left = Math.min(burst, left + Math.max(0, now - at) / perMs);
      at = now;
      if (left < 1) return false;
      left--;
      return true;
    },
  };
}
