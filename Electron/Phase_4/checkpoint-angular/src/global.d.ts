// =============================================================
// Gotcha #7: TYPE THE API.
// Tells TypeScript that `window.electronAPI` exists, and what's on it.
// The shape comes from electron/electron-api.ts, the same file preload.ts
// uses, so the two sides can never drift apart silently.
//
// It's OPTIONAL (`?`) on purpose: in a normal browser (`npm run web`)
// there is no preload, so window.electronAPI is undefined. The compiler
// then forces you to handle that case (see ElectronService).
// =============================================================
import type { ElectronAPI } from '../electron/electron-api';

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}

export {};
