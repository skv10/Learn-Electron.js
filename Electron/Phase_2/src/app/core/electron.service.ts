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
import type { AppInfo, OpenedFile } from '../../../electron/electron-api';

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
