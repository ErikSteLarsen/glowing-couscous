/** A V8 frame: `at … file:line:column`, or one of the locations V8 prints without a line. */
const frame = /^at .*(?::\d+:\d+\)?|\((?:<anonymous>|native|index \d+)\))$/;

/**
 * The first code locations of an error's stack, safe to log: the header repeats the message, which can span lines
 * (some starting with "at "), so the message is cut off before only real frames are kept.
 */
export function stackFrames(error: unknown) {
  if (!(error instanceof Error) || typeof error.stack !== 'string') return undefined;
  const { message, stack } = error;
  const start = message && stack.includes(message) ? stack.indexOf(message) + message.length : 0;
  return stack.slice(start).split('\n').map((line) => line.trim()).filter((line) => frame.test(line)).slice(0, 7);
}
