// =============================================================
// PHASE 3 CHECKPOINT · the tray icon (exercise 02, in TS)
// =============================================================
import { Menu, nativeImage, Tray } from 'electron';
import type { NativeImage } from 'electron';
import type { MenuCommand } from './electron-api';

export interface TrayDeps {
  isWindowVisible(): boolean;
  showWindow(): void;
  hideWindow(): void;
  send(command: MenuCommand): void;
  quit(): void;
}

/**
 * Draws a 16×16 dot so the exercise needs no image file. A real app ships
 * an .ico / .png and uses nativeImage.createFromPath(...) (Phase 4).
 * `dirty` adds a yellow centre: the tray shows unsaved changes too.
 */
function trayIcon(dirty: boolean): NativeImage {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      const alpha = Math.max(0, Math.min(1, size / 2 - 0.5 - d + 0.5));
      const inner = dirty && d < 3.5;
      const [r, g, b] = inner ? [224, 175, 104] : [221, 0, 49]; // Angular red, yellow centre
      const i = (y * size + x) * 4;
      buf[i] = b; // B G R A
      buf[i + 1] = g;
      buf[i + 2] = r;
      buf[i + 3] = Math.round(alpha * 255);
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

export class AppTray {
  // Kept on the instance: a Tray that's only in a local variable gets
  // garbage-collected and disappears (exercise 02, TRY IT 1).
  private readonly tray: Tray;
  private dirty = false;
  private docName: string | null = null;

  constructor(private readonly deps: TrayDeps) {
    this.tray = new Tray(trayIcon(false));
    this.tray.on('click', () => (deps.isWindowVisible() ? deps.hideWindow() : deps.showWindow()));
    this.refresh();
  }

  /** Call when the window is shown/hidden or the document changes. */
  refresh(state?: { dirty: boolean; name: string | null }): void {
    if (state) {
      if (state.dirty !== this.dirty) this.tray.setImage(trayIcon(state.dirty));
      this.dirty = state.dirty;
      this.docName = state.name;
    }
    const name = this.docName ?? 'Untitled';
    this.tray.setToolTip(`Angular in Electron · ${name}${this.dirty ? ' (unsaved)' : ''}`);

    const visible = this.deps.isWindowVisible();
    this.tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: visible ? 'Hide window' : 'Show window', click: () => (visible ? this.deps.hideWindow() : this.deps.showWindow()) },
        { type: 'separator' },
        { label: 'New document', click: () => this.deps.send({ type: 'new' }) },
        { label: 'Open…', click: () => this.deps.send({ type: 'open' }) },
        { label: `Save "${name}"`, enabled: this.dirty, click: () => this.deps.send({ type: 'save' }) },
        { type: 'separator' },
        { label: 'Quit', click: () => this.deps.quit() },
      ]),
    );
  }

  destroy(): void {
    this.tray.destroy();
  }
}
