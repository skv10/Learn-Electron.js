// =============================================================
// PHASE 3 CHECKPOINT · the editor page.
//
// Deliberately thin: everything lives in DocumentService, so the native menu
// and the tray work even when this page isn't on screen. The buttons here
// call the SAME methods the menu commands call.
// =============================================================
import { Component, inject } from '@angular/core';
import { DocumentService } from '../core/document.service';
import { ElectronService } from '../core/electron.service';

@Component({
  selector: 'app-editor',
  template: `
    <h1>6 · Checkpoint: native menu, tray, save to disk</h1>
    <p class="sub">
      @if (electron.isElectron) {
        Use <b>File</b> in the menu bar (<kbd>Ctrl+N</kbd> / <kbd>Ctrl+O</kbd> / <kbd>Ctrl+S</kbd> / <kbd>Ctrl+Shift+S</kbd>),
        or right-click the <b>tray icon</b>. Close the window with ✕: it hides to the tray.
      } @else {
        Browser mode: no native menu or tray. Open uses a file picker and Save becomes a download.
      }
    </p>

    <div class="card">
      <div class="row">
        <button (click)="doc.newDocument()">New</button>
        <button class="secondary" (click)="doc.open()">Open…</button>
        <button class="secondary" (click)="doc.save()" [disabled]="!doc.dirty()">Save</button>
        <button class="secondary" (click)="doc.save({ as: true })">Save As…</button>
        <!-- PHASE 5: an uncaught error, to see it arrive in main.log (lesson 05) -->
        <button class="secondary" data-testid="throw" (click)="throwTestError()">Throw a test error</button>
        <span class="doc-name">{{ doc.name() ?? 'Untitled' }}</span>
        @if (doc.dirty()) {
          <span class="warn">● unsaved changes</span>
        } @else {
          <span class="ok">✔ saved</span>
        }
      </div>
      <textarea
        class="editor"
        spellcheck="false"
        placeholder="Type something, then press Ctrl+S…"
        [value]="doc.content()"
        (input)="doc.content.set($any($event.target).value)"
      ></textarea>
      <p class="muted mono">{{ doc.status() }}</p>
      <!-- PHASE 6: heavy work off the main thread (lesson 02) -->
      <div class="row">
        <button class="secondary" data-testid="analyze" (click)="doc.analyze()" [disabled]="doc.analyzing()">
          {{ doc.analyzing() ? 'Analyzing…' : 'Analyze (utility process)' }}
        </button>
        @if (doc.stats(); as s) {
          <span class="mono" data-testid="stats">
            {{ s.words }} words · {{ s.uniqueWords }} unique · {{ s.sentences }} sentences · ~{{ s.readingMinutes }} min ·
            top: @for (t of s.topWords; track t.word) {<span>{{ t.word }} ({{ t.count }}) </span>}· {{ s.tookMs }} ms
          </span>
        }
      </div>
    </div>

    <div class="card explain">
      <p><b>The flow of a menu click:</b> File → Save (main, <code>menu.ts</code>) → <code>webContents.send('menu:command')</code>
        → preload → <code>ElectronService.menuCommand$</code> (back in the zone) → <code>DocumentService.save()</code>
        → <code>invoke('file:save')</code> → main writes the file (atomically).</p>
      <p><b>Why main tracks the path:</b> the page only ever sends <i>content</i>. It can't choose where to write, so a compromised page can't overwrite arbitrary files.</p>
    </div>
  `,
  styles: `
    .editor { width: 100%; min-height: 320px; margin-top: 12px; resize: vertical;
      background: #181825; color: var(--text); border: 1px solid var(--border); border-radius: 6px;
      padding: 10px 12px; font: 13px/1.5 Consolas, "Cascadia Code", monospace; }
    .doc-name { font-weight: 600; margin-left: 8px; }
    kbd { font: 12px Consolas, monospace; padding: 1px 5px; border-radius: 4px; border: 1px solid var(--border); background: #181825; }
  `,
})
export class EditorPage {
  protected readonly doc = inject(DocumentService);
  protected readonly electron = inject(ElectronService);

  /** PHASE 5: nothing catches this → LoggingErrorHandler → main.log. */
  protected throwTestError(): void {
    throw new Error('Test error from the editor (Phase 5)');
  }
}
