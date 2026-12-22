/** What a rider can change about their rider and bike. Shared by the page, the server and the 3D rider. */

export type Swatch = { id: string; label: string; hex: string };

export const palettes = {
  jersey: [
    { id: 'royal', label: 'Royal blue', hex: '#1649ea' },
    { id: 'navy', label: 'Navy', hex: '#1d2d50' },
    { id: 'black', label: 'Black', hex: '#1b1e24' },
    { id: 'white', label: 'White', hex: '#eceef0' },
    { id: 'red', label: 'Red', hex: '#b3262e' },
    { id: 'burgundy', label: 'Burgundy', hex: '#5e1f30' },
    { id: 'forest', label: 'Forest green', hex: '#23523f' },
    { id: 'sky', label: 'Sky blue', hex: '#7fb2d6' },
  ],
  shorts: [
    { id: 'midnight', label: 'Midnight', hex: '#192330' },
    { id: 'black', label: 'Black', hex: '#15171b' },
    { id: 'charcoal', label: 'Charcoal', hex: '#3a3f47' },
    { id: 'navy', label: 'Navy', hex: '#1d2d50' },
  ],
  shoes: [
    { id: 'white', label: 'White', hex: '#ffffff' },
    { id: 'black', label: 'Black', hex: '#1b1e24' },
    { id: 'silver', label: 'Silver', hex: '#a7adb4' },
    { id: 'red', label: 'Red', hex: '#a3242c' },
  ],
  socks: [
    { id: 'white', label: 'White', hex: '#ffffff' },
    { id: 'black', label: 'Black', hex: '#1b1e24' },
    { id: 'gray', label: 'Gray', hex: '#8d949c' },
    { id: 'navy', label: 'Navy', hex: '#1d2d50' },
    { id: 'red', label: 'Red', hex: '#b3262e' },
  ],
  helmet: [
    { id: 'royal', label: 'Royal blue', hex: '#1649ea' },
    { id: 'white', label: 'White', hex: '#eceef0' },
    { id: 'black', label: 'Black', hex: '#1b1e24' },
    { id: 'gray', label: 'Gray', hex: '#6d747d' },
    { id: 'red', label: 'Red', hex: '#b3262e' },
  ],
  frame: [
    { id: 'midnight-blue', label: 'Midnight blue', hex: '#123dba' },
    { id: 'carbon', label: 'Bare carbon', hex: '#23272d' },
    { id: 'white', label: 'White', hex: '#dfe2e5' },
    { id: 'deep-red', label: 'Deep red', hex: '#7d1c25' },
    { id: 'racing-green', label: 'Racing green', hex: '#1f4537' },
  ],
  /** Rims are always dark carbon. Only the finish changes. */
  rims: [
    { id: 'matte', label: 'Matte carbon', hex: '#20242a' },
    { id: 'gloss', label: 'Gloss carbon', hex: '#16191e' },
    { id: 'graphite', label: 'Graphite carbon', hex: '#2d3137' },
  ],
  wheelLettering: [
    { id: 'white', label: 'White', hex: '#ffffff' },
    { id: 'gray', label: 'Gray', hex: '#7a828b' },
    { id: 'none', label: 'No lettering', hex: '#20242a' },
  ],
} as const satisfies Record<string, readonly Swatch[]>;

export type Palette = keyof typeof palettes;

export const riderBodies = [{ id: 'male', label: 'Male' }, { id: 'female', label: 'Female' }] as const;

type WheelOption = { id: string; label: string; description: string; price?: number };
export const frontWheels = [
  { id: 'standard', label: 'Standard', description: 'Shallow rim with visible spokes' },
  { id: 'deep', label: 'Deep section', description: 'Tall aerodynamic rim' },
] as const satisfies readonly WheelOption[];
/** An option with a price is locked. Coins cannot be earned or spent yet, so nobody can select it. */
export const rearWheels = [
  ...frontWheels,
  { id: 'disc', label: 'Disc wheel', description: 'Solid carbon time trial wheel', price: 1500 },
] as const satisfies readonly WheelOption[];

export type RiderLook = { [P in Palette]: (typeof palettes)[P][number]['id'] } & {
  body: (typeof riderBodies)[number]['id'];
  frontWheel: (typeof frontWheels)[number]['id'];
  rearWheel: (typeof rearWheels)[number]['id'];
};

export const defaultLook: RiderLook = {
  body: 'male', jersey: 'royal', shorts: 'midnight', shoes: 'white', socks: 'white', helmet: 'royal',
  frame: 'midnight-blue', rims: 'matte', wheelLettering: 'white', frontWheel: 'deep', rearWheel: 'deep',
};

export function isLocked(option: WheelOption) {
  return option.price !== undefined;
}

const unlocked = (options: readonly WheelOption[]) => options.filter((option) => !isLocked(option));
const choices: Record<keyof RiderLook, readonly { id: string }[]> = {
  ...palettes, body: riderBodies, frontWheel: unlocked(frontWheels), rearWheel: unlocked(rearWheels),
};

/** Reads a saved look. Anything unknown, missing or locked falls back to the default for that part. */
export function readLook(value: unknown): RiderLook {
  const saved = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(choices).map(([key, options]) => [
    key, options.some(({ id }) => id === saved[key]) ? saved[key] : defaultLook[key as keyof RiderLook],
  ])) as RiderLook;
}

/** True when every part is present, known and free to use. */
export function isAvailableLook(value: unknown): value is RiderLook {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const look = value as Record<string, unknown>;
  return Object.keys(look).length === Object.keys(choices).length
    && Object.entries(choices).every(([key, options]) => options.some(({ id }) => id === look[key]));
}

export function swatch<P extends Palette>(palette: P, id: RiderLook[P]): Swatch {
  return palettes[palette].find((option) => option.id === id)!;
}
