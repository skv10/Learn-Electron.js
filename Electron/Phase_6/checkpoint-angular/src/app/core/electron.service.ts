// =============================================================
// ElectronService: the ONLY place in Angular that touches window.electronAPI.
//
// Gotcha #4: keep the app web-compatible.
//   Components inject this service and never look at `window` themselves.
//   Each method has a browser fallback, so `npm run web` still works.
//   When you mock this service in unit tests, nothing Electron-ish leaks in.
//
// Gotcha #3: Zone.js and IPC.
//   Callbacks from webContents.send arrive OUTSIDE Angular's zone. The
//   Observables below re-enter it with NgZone.run(), so components can use
//   them like any other Observable (async pipe, toSignal, subscribe).
// =============================================================
import { Injectable, NgZone, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { AppInfo, MenuCommand, OpenedFile, SavedFile, TextStats } from '../../../electron/electron-api';

@Injectable({ providedIn: 'root' })
export class ElectronService {
  private readonly zone = inject(NgZone);

  /** undefined in a normal browser, because there's no preload there. */
  private readonly api = window.electronAPI;

  readonly isElectron = this.api !== undefined;

  // ---------- Pattern 1: invoke / handle ----------

  getAppInfo(): Promise<AppInfo | null> {
    return this.api ? this.api.getAppInfo() : Promise.resolve(null);
  }

  /** Native Open dialog in Electron. Components show a fallback in the browser. */
  openFile(): Promise<OpenedFile | null> {
    if (!this.api) return Promise.reject(new Error('openFile() needs Electron'));
    return this.api.openFile();
  }

  // ---------- PHASE 3: saving ----------

  /** Save to the current file (dialog the first time). null = cancelled. */
  saveFile(content: string): Promise<SavedFile | null> {
    if (!this.api) return Promise.reject(new Error('saveFile() needs Electron'));
    return this.api.saveFile(content);
  }

  /** PHASE 6: document statistics, computed in a utility process by main. */
  analyzeDocument(content: string): Promise<TextStats> {
    if (!this.api) return Promise.reject(new Error('analyzeDocument() needs Electron'));
    return this.api.analyzeDocument(content);
  }

  /** Always ask where to save. null = cancelled. */
  saveFileAs(content: string): Promise<SavedFile | null> {
    if (!this.api) return Promise.reject(new Error('saveFileAs() needs Electron'));
    return this.api.saveFileAs(content);
  }

  /** "New document": main forgets the path, so the next save asks where. */
  forgetFile(): void {
    this.api?.forgetFile();
  }

  /** Tell main about unsaved changes. In a browser there's nobody to tell. */
  setDocumentState(state: { dirty: boolean; name: string | null }): void {
    this.api?.setDocumentState(state);
  }

  /**
   * PHASE 3: clicks on the native menu and the tray. Same pattern as clock$:
   * re-enter Angular's zone, unsubscribe = remove the IPC listener.
   * In a browser there's no native menu, so it simply never emits.
   */
  readonly menuCommand$ = new Observable<MenuCommand>((subscriber) => {
    if (!this.api) return;
    return this.api.onMenuCommand((command) => this.zone.run(() => subscriber.next(command)));
  });

  // ---------- Pattern 3: pushes, as Observables (the RIGHT way) ----------

  /** The time, pushed from main every second. */
  readonly clock$ = new Observable<string>((subscriber) => {
    if (!this.api) {
      // Browser fallback. setInterval IS patched by Zone.js, so no zone.run needed.
      const id = setInterval(() => subscriber.next(`${new Date().toLocaleTimeString()} (browser)`), 1000);
      return () => clearInterval(id);
    }
    // The teardown function = the unsubscribe from preload.ts. When the
    // component unsubscribes (or the async pipe is destroyed), the IPC
    // listener is removed too. No leaks.
    return this.api.onClockTick((time) => this.zone.run(() => subscriber.next(time)));
  });

  /** Starts a fake export in main and emits 0..100, then completes. */
  exportProgress(): Observable<number> {
    return new Observable<number>((subscriber) => {
      if (!this.api) {
        subscriber.error(new Error('Export needs Electron'));
        return;
      }
      const unsubscribe = this.api.onExportProgress((percent) =>
        this.zone.run(() => {
          subscriber.next(percent);
          if (percent >= 100) subscriber.complete();
        }),
      );
      this.api.startExport(); // Pattern 2: fire-and-forget
      return unsubscribe;
    });
  }

  // ---------- The WRONG way, kept only for the Zone.js lesson ----------

  /** Raw callback, no NgZone.run. Don't copy this into real code. */
  onClockTickRaw(callback: (time: string) => void): () => void {
    if (!this.api) {
      const id = setInterval(() => callback(`${new Date().toLocaleTimeString()} (browser)`), 1000);
      return () => clearInterval(id);
    }
    return this.api.onClockTick(callback);
  }
}

// 🧪 TRY IT
// 1. Add `saveFile(content: string)` here after adding 'file:save' to
//    electron-api.ts and main.ts (see 🧪 TRY IT in main.ts).
// 2. Write a fake for unit tests:
//      { provide: ElectronService, useValue: { isElectron: true, openFile: async () => ({...}) } }
//    Why is that much easier than faking window.electronAPI in every test?
