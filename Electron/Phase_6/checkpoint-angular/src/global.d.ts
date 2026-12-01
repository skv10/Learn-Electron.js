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

/**
 * PHASE 5: what electron-log's own preload puts on `window` (only when
 * main called log.initialize()). Typed here by hand, so Angular doesn't
 * depend on the electron-log package. Optional: not there in a browser.
 */
export interface ElectronLogFunctions {
  error(...params: unknown[]): void;
  warn(...params: unknown[]): void;
  info(...params: unknown[]): void;
  verbose(...params: unknown[]): void;
  debug(...params: unknown[]): void;
  silly(...params: unknown[]): void;
  log(...params: unknown[]): void;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
    __electronLog?: ElectronLogFunctions; // PHASE 5
  }
}

export {};
