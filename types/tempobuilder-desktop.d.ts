/** Bridge exposed by the TempoBuilder desktop app (Electron preload). Absent in browsers. */
export type TempoBuilderDesktopRecording = { key: string; savedAt: string; json: string };

export type TempoBuilderDesktopBridge = {
  isDesktop: true;
  version: string;
  saveRecording(key: string, json: string): Promise<void>;
  listRecordings(): Promise<TempoBuilderDesktopRecording[]>;
  deleteRecording(key: string): Promise<void>;
  /** Blocks system and display sleep while true. Absent in app versions that block sleep whenever the window is open. */
  setRideAwake?(active: boolean): void;
  /** Absent in app versions that block the YouTube player (0.2.2 and earlier). */
  youtube?: TempoBuilderDesktopYouTube;
};

export type TempoBuilderDesktopYouTube = {
  /** Opens this site's Send to TempoBuilder bookmark page in the system browser. */
  openBookmarkPage(): Promise<void>;
  /** Called with a video sent by a `tempo-ride://video` link. Returns an unsubscribe function. */
  onVideo(callback: (video: { url: string; startSec: number }) => void): () => void;
};

declare global {
  interface Window {
    tempoDesktop?: TempoBuilderDesktopBridge;
  }
}
