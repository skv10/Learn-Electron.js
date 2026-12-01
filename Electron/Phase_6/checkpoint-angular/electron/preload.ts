// =============================================================
// PRELOAD (TypeScript version of what you wrote in Phase 1)
//
// Compiled by electron/tsconfig.json to dist-electron/preload.js.
//
// Remember: with sandbox: true, a preload can only require('electron')
// (and a few built-ins). It can NOT require your own files.
// That's why the only other import is `import type`: types vanish at
// compile time, so the output .js has a single require('electron').
// Open dist-electron/preload.js after `npm run electron:compile` to check.
// =============================================================
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { ElectronAPI, MenuCommand } from './electron-api';

/** Subscribe to a main → renderer channel; returns an unsubscribe function. */
function subscribe<T>(channel: string, callback: (value: T) => void): () => void {
  // Never hand the raw `event` to the page: it contains event.sender.
  const listener = (_event: IpcRendererEvent, value: T) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

// Typing the object as ElectronAPI means TypeScript errors here if the
// preload and the contract (electron-api.ts) ever disagree.
const api: ElectronAPI = {
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  openFile: () => ipcRenderer.invoke('file:open'),
  saveFile: (content) => ipcRenderer.invoke('file:save', content), // Phase 3
  saveFileAs: (content) => ipcRenderer.invoke('file:save-as', content), // Phase 3
  analyzeDocument: (content) => ipcRenderer.invoke('doc:analyze', content), // Phase 6

  startExport: () => ipcRenderer.send('export:start'),
  forgetFile: () => ipcRenderer.send('file:forget'), // Phase 3
  setDocumentState: (state) => ipcRenderer.send('doc:state', state), // Phase 3

  onClockTick: (cb) => subscribe<string>('clock:tick', cb),
  onExportProgress: (cb) => subscribe<number>('export:progress', cb),
  onMenuCommand: (cb) => subscribe<MenuCommand>('menu:command', cb), // Phase 3
};

// The name 'electronAPI' must match `Window.electronAPI` in src/global.d.ts.
contextBridge.exposeInMainWorld('electronAPI', api);
