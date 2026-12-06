import { parseBackOrigin, withBackOrigin } from '../app-navigation.ts';

/** Operating systems the TempoBuilder desktop app ships installers for. */
export type RideOs = 'windows' | 'macos' | 'linux' | 'other';

export type RideDownload = { id: string; os: Exclude<RideOs, 'other'>; label: string; fileName: string; url: string };

/** The released TempoBuilder version the website links to. Must match `desktop/package.json` (a test enforces it). */
export const RIDE_DESKTOP_VERSION = '0.5.1';

/**
 * True for a desktop app too old to finish Google sign-in. Before 0.5.0 the app opened Google in the
 * system browser without the hand-off back to its own window, so the callback lacked Auth.js's state
 * cookie and failed as `error=Configuration`. A missing or unreadable version is treated as too old.
 */
export function desktopAppCannotFinishGoogleSignIn(version: string | null | undefined): boolean {
  const match = /^(\d+)\.(\d+)\./.exec(version ?? '');
  if (!match) return true;
  const [major, minor] = [Number(match[1]), Number(match[2])];
  return major === 0 && minor < 5;
}

/** Pinned to the release tag so the links never depend on which GitHub release is marked latest. */
const DEFAULT_RIDE_DOWNLOAD_BASE = `https://github.com/ErikSteLarsen/glowing-couscous/releases/download/desktop-v${RIDE_DESKTOP_VERSION}`;

const DOWNLOADS: Array<Omit<RideDownload, 'url'>> = [
  { id: 'windows', os: 'windows', label: 'Windows installer', fileName: 'TempoBuilder-Windows-Setup.exe' },
  { id: 'macos-arm64', os: 'macos', label: 'macOS (Apple silicon)', fileName: 'TempoBuilder-macOS-arm64.dmg' },
  { id: 'macos-x64', os: 'macos', label: 'macOS (Intel)', fileName: 'TempoBuilder-macOS-x64.dmg' },
  { id: 'linux-appimage', os: 'linux', label: 'Linux AppImage', fileName: 'TempoBuilder-Linux.AppImage' },
  { id: 'linux-deb', os: 'linux', label: 'Linux .deb (Debian, Ubuntu)', fileName: 'TempoBuilder-Linux.deb' },
];

export type OsHints = { platform?: string | null; userAgent?: string | null; maxTouchPoints?: number };

/** Detects the desktop OS from `navigator.userAgentData.platform` or the user agent. Phones and tablets are `other`. */
export function detectRideOs({ platform, userAgent, maxTouchPoints = 0 }: OsHints): RideOs {
  const ua = userAgent ?? '';
  if (/android|iphone|ipad|ipod|cros|windows phone|\bmobile\b/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1)) return 'other';
  const source = `${platform ?? ''} ${ua}`.toLowerCase();
  if (/windows|win32|win64/.test(source)) return 'windows';
  if (/mac ?os|macintosh|mac os x/.test(source)) return 'macos';
  if (/linux|x11|ubuntu|fedora/.test(source)) return 'linux';
  return 'other';
}

/** Release asset base; a configured override wins, trailing slashes are dropped. */
export function rideDownloadBase(override?: string | null): string {
  const trimmed = override?.trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_RIDE_DOWNLOAD_BASE;
}

/** The configured release asset base. The old `NEXT_PUBLIC_WATTONAUT_RIDE_DOWNLOAD_URL` and `NEXT_PUBLIC_TEMPO_RIDE_DOWNLOAD_URL` names are still read in case a deployment sets them. */
export function configuredRideDownloadBase(): string {
  return rideDownloadBase(process.env.NEXT_PUBLIC_TEMPOBUILDER_RIDE_DOWNLOAD_URL || process.env.NEXT_PUBLIC_WATTONAUT_RIDE_DOWNLOAD_URL || process.env.NEXT_PUBLIC_TEMPO_RIDE_DOWNLOAD_URL);
}

export type MacArchitecture = 'arm' | 'x86';

const MAC_DOWNLOAD_IDS: Record<MacArchitecture, string> = { arm: 'macos-arm64', x86: 'macos-x64' };

/** Normalizes `userAgentData` high-entropy hints to a Mac chip, or null when the browser gives no usable answer. */
export function macArchitectureFromHints(hints: { architecture?: string | null } | null | undefined): MacArchitecture | null {
  const architecture = hints?.architecture?.toLowerCase();
  if (architecture === 'arm') return 'arm';
  if (architecture === 'x86') return 'x86';
  return null;
}

/**
 * Installers split into the ones to offer first and the rest. On macOS a known chip narrows the
 * recommendation to one .dmg; without a hint both are recommended, Apple silicon first.
 */
export function rideDownloadChoices(os: RideOs, base = DEFAULT_RIDE_DOWNLOAD_BASE, architecture?: MacArchitecture | null): { recommended: RideDownload[]; others: RideDownload[] } {
  const all = DOWNLOADS.map((download) => ({ ...download, url: `${base}/${download.fileName}` }));
  const macChip = architecture ? MAC_DOWNLOAD_IDS[architecture] : null;
  const isRecommended = (download: RideDownload) => download.os === os && (!macChip || download.id === macChip);
  return { recommended: all.filter(isRecommended), others: all.filter((download) => !isRecommended(download)) };
}

/** Short first-run instructions for each OS; the builds are unsigned. */
export function rideInstallHints(os: RideOs): string[] {
  switch (os) {
    case 'windows':
      return [
        'Run the installer. If Windows warns about an unrecognized app, choose More info, then Run anyway.',
        'After that, the website can open the desktop app for you.',
      ];
    case 'macos':
      return [
        'Open the .dmg and drag TempoBuilder to Applications. If you have the older Tempo Ride or TempoBuilder Ride app, quit it and move it to the Trash first.',
        'The app isn’t signed yet. If macOS won’t open it, go to System Settings → Privacy & Security and choose Open Anyway.',
      ];
    case 'linux':
      return [
        'AppImage: move it to a folder you keep (for example ~/Applications), make it executable with chmod +x TempoBuilder-Linux.AppImage, then open it once. After that, the website can open it for you. Delete the older Tempo Ride AppImage (Tempo-Ride-Linux.AppImage or Tempo-Ride.AppImage) so it can’t take over ride links.',
        'Or install the .deb with sudo apt install ./TempoBuilder-Linux.deb.',
        'Allow Bluetooth access when asked. Your Linux user may need to be in the bluetooth group.',
      ];
    default:
      return ['TempoBuilder runs on Windows, macOS and Linux. On this device, ride in your browser instead.'];
  }
}

/** The ride screen for riding without a workout; a workout can be started from it mid-ride. */
export const FREE_RIDE_PATH = '/athlete/ride/free';

export function rideSessionPath(sessionId: number, from?: string, calendar?: string | null): string {
  const path = `/athlete/ride/${sessionId}`;
  const origin = parseBackOrigin('session-ride', from);
  if (origin) return withBackOrigin(path, origin, calendar);
  return from ? `${path}?from=${encodeURIComponent(from)}` : path;
}

export function rideAppLink(rideUrl: string): string {
  return `tempo-ride://open?url=${encodeURIComponent(rideUrl)}`;
}

export const RIDE_APP_LAUNCH_TIMEOUT_MS = 1500;
