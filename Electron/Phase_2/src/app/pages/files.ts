// =============================================================
// Lesson 2: Calling main from a component, with a browser fallback.
//
// The component never touches window.electronAPI. It asks ElectronService,
// and checks isElectron to decide which UI to show (gotcha #4).
// =============================================================
import { Component, inject, signal } from '@angular/core';
import { ElectronService } from '../core/electron.service';

interface ShownFile {
  name: string;
  size: number;
  path: string;
  content: string;
}

@Component({
  selector: 'app-files',
  template: `
    <h1>2 · Files: IPC from a component</h1>
    <p class="sub">Component → ElectronService → window.electronAPI → preload → ipcMain.handle('file:open') → native dialog + fs.</p>

    <div class="card">
      <div class="row">
        @if (electron.isElectron) {
          <button (click)="openNative()">Open file (native dialog)</button>
          <span class="muted">Path chosen by main, contents read by main, sent back over IPC.</span>
        } @else {
          <label class="button-like">
            Choose file (browser fallback)
            <input type="file" hidden (change)="openInBrowser($event)" />
          </label>
          <span class="muted">No Electron here, so we use a plain &lt;input type="file"&gt;. Same app, still works.</span>
        }
      </div>
      @if (error()) { <pre class="out err">{{ error() }}</pre> }
    </div>

    @if (file(); as f) {
      <div class="card">
        <table>
          <tr><th>Name</th><td class="mono">{{ f.name }}</td></tr>
          <tr><th>Size</th><td class="mono">{{ f.size }} bytes</td></tr>
          <tr><th>Full path</th><td class="mono">{{ f.path }}</td></tr>
        </table>
        <pre class="out">{{ f.content }}</pre>
      </div>
    }
  `,
})
export class FilesPage {
  protected readonly electron = inject(ElectronService);
  protected readonly file = signal<ShownFile | null>(null);
  protected readonly error = signal('');

  async openNative(): Promise<void> {
    this.error.set('');
    try {
      const opened = await this.electron.openFile();
      if (opened) this.file.set(opened); // null = user pressed Cancel
    } catch (err) {
      // Errors thrown in ipcMain.handle arrive here, prefixed with
      // "Error invoking remote method 'file:open': ..."
      this.error.set(String(err));
    }
  }

  async openInBrowser(event: Event): Promise<void> {
    const picked = (event.target as HTMLInputElement).files?.[0];
    if (!picked) return;
    this.file.set({
      name: picked.name,
      size: picked.size,
      path: '(browsers never reveal the real path)',
      content: await picked.text(),
    });
  }
}

// 🧪 TRY IT
// 1. Open a file bigger than 1 MB. Where does the error come from, and what
//    text does Electron add in front of the message?
// 2. Add a "Save" button that only appears in Electron (needs file:save from
//    the TRY IT in main.ts). In the browser, fall back to downloading a Blob.
