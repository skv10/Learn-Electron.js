// =============================================================
// PHASE 3 CHECKPOINT · DocumentService: the open document, app-wide.
//
// Why a SERVICE and not the editor component?
//   File → Save can be clicked while you're on ANY page, or even while the
//   window is hidden in the tray. A component only exists while its route
//   is shown, so it would miss those commands. A root service lives as
//   long as the app, so menu/tray commands always have someone to talk to.
//
// Web-compatible (Phase 2, gotcha #4):
//   Electron → native dialogs, real files on disk (via ElectronService)
//   Browser  → <input type="file"> to open, a Blob download to "save"
// =============================================================
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ElectronService } from './electron.service';
import { LoggerService } from './logger.service';
import type { MenuCommand, TextStats } from '../../../electron/electron-api';

@Injectable({ providedIn: 'root' })
export class DocumentService {
  private readonly electron = inject(ElectronService);
  private readonly router = inject(Router);
  private readonly logger = inject(LoggerService); // PHASE 5

  readonly content = signal('');
  /** Name to show (no path: the page never needs the real path). */
  readonly name = signal<string | null>(null);
  /** Content as it was on disk, to know whether there are unsaved changes. */
  private readonly savedContent = signal('');
  readonly dirty = computed(() => this.content() !== this.savedContent());
  readonly status = signal('');
  /** PHASE 6: the result of the last analysis (null = none yet). */
  readonly stats = signal<TextStats | null>(null);
  readonly analyzing = signal(false);

  constructor() {
    // Keep main (menu Save item, tray icon, window title, quit warning) in sync.
    effect(() => this.electron.setDocumentState({ dirty: this.dirty(), name: this.name() }));

    // Menu + tray commands. Root services live forever, so no unsubscribe.
    this.electron.menuCommand$.subscribe((command) => void this.handle(command));
  }

  private async handle(command: MenuCommand): Promise<void> {
    if (command.type === 'navigate') {
      await this.router.navigateByUrl(command.url);
      return;
    }
    // File commands: show the editor first, so the user sees what happens.
    if (!this.router.url.startsWith('/editor')) await this.router.navigateByUrl('/editor');
    if (command.type === 'new') this.newDocument();
    if (command.type === 'open') await this.open();
    if (command.type === 'save') await this.save();
    if (command.type === 'save-as') await this.save({ as: true });
  }

  /** Ask before throwing away unsaved changes. */
  private confirmDiscard(): boolean {
    // window.confirm() works in Electron too (a native message box). Fine for
    // a checkpoint; a real app would use its own dialog component.
    return !this.dirty() || confirm(`Discard unsaved changes to "${this.name() ?? 'Untitled'}"?`);
  }

  newDocument(): void {
    if (!this.confirmDiscard()) return;
    this.electron.forgetFile();
    this.content.set('');
    this.savedContent.set('');
    this.name.set(null);
    this.status.set('New document');
  }

  async open(): Promise<void> {
    if (!this.confirmDiscard()) return;
    try {
      const file = this.electron.isElectron ? await this.electron.openFile() : await this.pickFileInBrowser();
      if (!file) return; // cancelled
      this.content.set(file.content);
      this.savedContent.set(file.content);
      this.name.set(file.name);
      this.status.set(`Opened ${file.name} (${file.size} bytes)`);
      this.logger.info(`opened ${file.name} (${file.size} bytes)`); // PHASE 5: names only, never content
    } catch (err) {
      this.status.set(`✖ ${String(err)}`);
      this.logger.error('open failed', err); // PHASE 5
    }
  }

  async save({ as = false } = {}): Promise<void> {
    const text = this.content();
    try {
      if (!this.electron.isElectron) {
        this.downloadInBrowser(text);
        return;
      }
      const saved = as ? await this.electron.saveFileAs(text) : await this.electron.saveFile(text);
      if (!saved) {
        this.status.set('Save cancelled');
        return;
      }
      this.savedContent.set(text); // only now is it "clean"
      this.name.set(saved.name);
      this.status.set(`✔ Saved ${saved.size} bytes to ${saved.path}`);
    } catch (err) {
      this.status.set(`✖ ${String(err)}`);
      this.logger.error('save failed', err); // PHASE 5
    }
  }

  /** PHASE 6: word statistics. Main runs them in a utility process (lesson 02). */
  async analyze(): Promise<void> {
    if (!this.electron.isElectron) {
      this.status.set('Analyze needs Electron (it runs in a utility process)');
      return;
    }
    this.analyzing.set(true);
    try {
      this.stats.set(await this.electron.analyzeDocument(this.content()));
    } catch (err) {
      this.status.set(`✖ ${String(err)}`);
      this.logger.error('analyze failed', err);
    } finally {
      this.analyzing.set(false);
    }
  }

  // ---------- Browser fallbacks ----------

  private pickFileInBrowser(): Promise<{ name: string; size: number; content: string } | null> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.txt,.md,.json,.log,text/*';
      input.onchange = async () => {
        const file = input.files?.[0];
        resolve(file ? { name: file.name, size: file.size, content: await file.text() } : null);
      };
      input.oncancel = () => resolve(null);
      input.click();
    });
  }

  private downloadInBrowser(text: string): void {
    // A browser can't write to disk; the closest thing is a download.
    const name = this.name() ?? 'untitled.txt';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    this.savedContent.set(text);
    this.name.set(name);
    this.status.set(`Downloaded ${name} (browser fallback: no real "save" on the web)`);
  }
}
