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

/** PHASE 3 CHECKPOINT: what a save returns. */
export interface SavedFile {
  path: string;
  name: string;
  size: number;
}

/** PHASE 6: document statistics, computed in a utility process. */
export type { TextStats } from './text-stats';
import type { TextStats } from './text-stats';

/**
 * PHASE 3 CHECKPOINT: commands the native menu and the tray send to Angular.
 * A union type, so a typo like 'sve' is a compile error on both sides.
 */
export type MenuCommand =
  | { type: 'new' }
  | { type: 'open' }
  | { type: 'save' }
  | { type: 'save-as' }
  | { type: 'navigate'; url: string };

export interface ElectronAPI {
  // Pattern 1: invoke / handle (returns a Promise)
  getAppInfo(): Promise<AppInfo>;
  /** Shows a native Open dialog. Resolves to null if the user cancels. */
  openFile(): Promise<OpenedFile | null>;
  /**
   * PHASE 3: saves to the file that was last opened/saved (main remembers
   * it). Shows a Save dialog the first time. null = user cancelled.
   */
  saveFile(content: string): Promise<SavedFile | null>;
  /** PHASE 3: always shows the Save dialog. null = user cancelled. */
  saveFileAs(content: string): Promise<SavedFile | null>;
  /** PHASE 6: word counts etc. Runs in a utilityProcess, so main never freezes. */
  analyzeDocument(content: string): Promise<TextStats>;

  // Pattern 2: send / on (fire-and-forget)
  startExport(): void;
  /** PHASE 3: "New document": the next saveFile() asks where to save. */
  forgetFile(): void;
  /** PHASE 3: tells main about unsaved changes (menu, title, quit warning). */
  setDocumentState(state: { dirty: boolean; name: string | null }): void;

  // Pattern 3: pushes from main. Each returns an UNSUBSCRIBE function.
  onClockTick(callback: (time: string) => void): () => void;
  onExportProgress(callback: (percent: number) => void): () => void;
  /** PHASE 3: a menu item or tray item was clicked. */
  onMenuCommand(callback: (command: MenuCommand) => void): () => void;
}
