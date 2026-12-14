/** Durations use non-breaking spaces so "1h 30m" never wraps across lines. */
export function formatDuration(durationSec: number) {
  const totalSeconds = Math.round(durationSec);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const remainder = seconds > 0 ? `\u00A0${seconds}s` : '';

  if (hours > 0) {
    return `${hours}h\u00A0${String(minutes).padStart(2, '0')}m${remainder}`;
  }

  if (minutes > 0) return `${minutes}m${remainder}`;
  return seconds > 0 ? `${seconds}s` : '0m';
}

/** Like `formatDuration`, but a whole hour stays "1h". Minutes after hours are padded, as in "1h 03m 30s". */
export function formatDurationExact(durationSec: number) {
  const hours = Math.floor(durationSec / 3600);
  const minutes = Math.floor((durationSec % 3600) / 60);
  const seconds = durationSec % 60;
  const minuteText = hours ? (minutes || seconds ? `${String(minutes).padStart(2, '0')}m` : '') : minutes ? `${minutes}m` : '';
  return [hours ? `${hours}h` : '', minuteText, seconds || (!hours && !minutes) ? `${seconds}s` : ''].filter(Boolean).join('\u00A0');
}

export function formatClock(durationSec: number): string {
  const total = Math.max(0, Math.round(durationSec));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}
