// =============================================================
// PHASE 3 CHECKPOINT · the native application menu (exercise 01, in TS)
//
// The menu never edits documents itself. Each click becomes a typed
// MenuCommand that main PUSHES to Angular ('menu:command'), where
// DocumentService does the work. Same split as in exercise 01.
// =============================================================
import { app, dialog, Menu, shell } from 'electron';
import type { BrowserWindow, MenuItemConstructorOptions } from 'electron';
import type { MenuCommand } from './electron-api';
import { logFilePath } from './diagnostics'; // PHASE 5: show the log file in About

export interface MenuDeps {
  getWindow(): BrowserWindow | null;
  /** Deliver a command to Angular (shows the window first). */
  send(command: MenuCommand): void;
  closeToTray: boolean;
  onCloseToTrayChange(value: boolean): void;
}

export function buildAppMenu(deps: MenuDeps): void {
  const isMac = process.platform === 'darwin';
  const go = (url: string) => () => deps.send({ type: 'navigate', url });

  const template: MenuItemConstructorOptions[] = [
    ...(isMac ? [{ role: 'appMenu' } as MenuItemConstructorOptions] : []),
    {
      label: '&File',
      submenu: [
        { label: 'New', accelerator: 'CmdOrCtrl+N', click: () => deps.send({ type: 'new' }) },
        { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: () => deps.send({ type: 'open' }) },
        { type: 'separator' },
        // Starts disabled. setSaveEnabled() turns it on when there are unsaved changes.
        { id: 'save', label: 'Save', accelerator: 'CmdOrCtrl+S', enabled: false, click: () => deps.send({ type: 'save' }) },
        { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: () => deps.send({ type: 'save-as' }) },
        { type: 'separator' },
        {
          label: 'Close to Tray',
          type: 'checkbox',
          checked: deps.closeToTray,
          click: (item) => deps.onCloseToTrayChange(item.checked),
        },
        { type: 'separator' },
        // NOT { role: 'quit' }: a role quits straight away. Our own item
        // goes through app.quit() → before-quit → the unsaved-changes check.
        { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
      ],
    },
    {
      label: '&Edit',
      submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
    },
    {
      label: '&Go',
      submenu: [
        { label: 'Where am I?', accelerator: 'CmdOrCtrl+1', click: go('/') },
        { label: 'Files', accelerator: 'CmdOrCtrl+2', click: go('/files') },
        { label: 'Zone.js & IPC', accelerator: 'CmdOrCtrl+3', click: go('/zone') },
        { label: 'Routing', accelerator: 'CmdOrCtrl+4', click: go('/routing') },
        { label: 'file:// vs http://', accelerator: 'CmdOrCtrl+5', click: go('/origin') },
        { label: 'Checkpoint: Editor', accelerator: 'CmdOrCtrl+6', click: go('/editor') },
      ],
    },
    {
      label: '&View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      role: 'help',
      submenu: [
        {
          label: 'About',
          click: () => {
            const win = deps.getWindow();
            const options = {
              type: 'info' as const,
              title: 'About',
              message: `${app.getName()} ${app.getVersion()}`, // PHASE 4: from package.json
              detail: `Phase 6 checkpoint: lazy pages, a utility process, performance and leak tests, CI.\nLog file: ${logFilePath()}\n${app.isPackaged ? 'Installed (packaged) build' : 'Development build'}\n\nElectron ${process.versions.electron} · Chrome ${process.versions.chrome} · Node ${process.versions.node}`,
            };
            void (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
          },
        },
        { label: 'Electron docs', click: () => void shell.openExternal('https://www.electronjs.org/docs/latest') },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/** Enable File → Save only when there's something to save. */
export function setSaveEnabled(enabled: boolean): void {
  const item = Menu.getApplicationMenu()?.getMenuItemById('save');
  if (item) item.enabled = enabled;
}
