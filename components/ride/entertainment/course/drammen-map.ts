let map: Promise<string> | undefined;

/** The Drammen map file, downloaded once and kept as text, so the course also opens without a connection. */
export function loadDrammenMap(): Promise<string> {
  map ??= fetch('/courses/drammen.json').then((response) => {
    if (!response.ok) throw new Error(`The Drammen map did not load (${response.status})`);
    return response.text();
  }).catch((error: unknown) => {
    map = undefined;
    throw error;
  });
  return map;
}
