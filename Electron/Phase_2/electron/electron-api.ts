// =============================================================
// THE CONTRACT between Electron and Angular (gotcha #7: type the API)
//
// This file holds TYPES ONLY. It is imported with `import type` by:
//   - electron/preload.ts   → so the object it exposes must match
//   - src/global.d.ts       → so Angular knows what window.electronAPI is
//
// Change a method here and BOTH sides fail to compile until they agree.
// That is the whole point: no more `(window as any).electronAPI`.
// =============================================================

/** How main.ts loaded the Angular app. See loadAngular() in main.ts. */
export type LoadMode = 'dev' | 'file' | 'protocol';

export interface AppInfo {
  mode: LoadMode;
  /** The exact URL main.ts handed to the window. */
  loadedFrom: string;
  versions: { electron: string; chrome: string; node: string };
  platform: string;
  userData: string;
}

export interface OpenedFile {
  path: string;
  name: string;
  size: number;
  content: string;
}

export interface ElectronAPI {
  // Pattern 1: invoke / handle (returns a Promise)
  getAppInfo(): Promise<AppInfo>;
  /** Shows a native Open dialog. Resolves to null if the user cancels. */
  openFile(): Promise<OpenedFile | null>;

  // Pattern 2: send / on (fire-and-forget)
  startExport(): void;

  // Pattern 3: pushes from main. Each returns an UNSUBSCRIBE function.
  onClockTick(callback: (time: string) => void): () => void;
  onExportProgress(callback: (percent: number) => void): () => void;
}
