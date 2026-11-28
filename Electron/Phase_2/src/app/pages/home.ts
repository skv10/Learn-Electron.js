// =============================================================
// Lesson 1: Where am I running?
// The same Angular code runs in 4 situations. This page tells you which.
//   npm run web            → browser, no Electron at all
//   npm start              → Electron loading http://localhost:4200
//   npm run prod           → Electron loading file://.../index.html
//   npm run prod:protocol  → Electron loading app://bundle/
// Run all four and compare this page.
// =============================================================
import { Component, OnInit, inject, signal } from '@angular/core';
import { ElectronService } from '../core/electron.service';
import type { AppInfo } from '../../../electron/electron-api';

@Component({
  selector: 'app-home',
  template: `
    <h1>1 · Where am I running?</h1>
    <p class="sub">Run this app four different ways (see README) and compare this page each time.</p>

    <div class="card">
      <table>
        <tr><th>window.electronAPI exists?</th>
          <td [class.ok]="electron.isElectron" [class.warn]="!electron.isElectron">{{ electron.isElectron }}</td></tr>
        <tr><th>location.href</th><td class="mono">{{ href }}</td></tr>
        <tr><th>document.baseURI (from &lt;base href&gt;)</th><td class="mono">{{ baseURI }}</td></tr>
        @if (info(); as i) {
          <tr><th>Load mode (from main.ts)</th><td class="mono">{{ i.mode }}</td></tr>
          <tr><th>main.ts loaded</th><td class="mono">{{ i.loadedFrom }}</td></tr>
          <tr><th>Electron / Chrome / Node</th>
            <td class="mono">{{ i.versions.electron }} / {{ i.versions.chrome }} / {{ i.versions.node }}</td></tr>
          <tr><th>Platform</th><td class="mono">{{ i.platform }}</td></tr>
          <tr><th>userData folder</th><td class="mono">{{ i.userData }}</td></tr>
        } @else if (!electron.isElectron) {
          <tr><th>Load mode</th><td class="muted">No main process. This is a plain browser tab.</td></tr>
        }
      </table>
    </div>

    <h2>What each mode means</h2>
    <div class="card">
      <table>
        <tr><th><code>dev</code> (npm start)</th>
          <td>Electron points at <code>ng serve</code>. Live reload, source maps, DevTools open. Behaves almost like Chrome.</td></tr>
        <tr><th><code>file</code> (npm run prod)</th>
          <td><code>loadFile(dist/.../index.html)</code>. What most tutorials ship. Needs a relative <code>&lt;base href&gt;</code> and hash routing.</td></tr>
        <tr><th><code>protocol</code> (npm run prod:protocol)</th>
          <td><code>app://bundle/</code> served by <code>protocol.handle</code> in main.ts. A real origin, so path routing and reloads behave like the web. (Cookies still don't: see lesson 5.)</td></tr>
        <tr><th>browser (npm run web)</th>
          <td>No preload, so <code>window.electronAPI</code> is undefined and every feature falls back.</td></tr>
      </table>
    </div>
  `,
})
export class HomePage implements OnInit {
  protected readonly electron = inject(ElectronService);
  protected readonly info = signal<AppInfo | null>(null);
  protected readonly href = location.href;
  protected readonly baseURI = document.baseURI;

  async ngOnInit(): Promise<void> {
    // A Promise from invoke() resolves inside the zone (Zone.js patches
    // Promise), so a plain field would work here too. Pushes are different:
    // see lesson 3.
    this.info.set(await this.electron.getAppInfo());
  }
}
