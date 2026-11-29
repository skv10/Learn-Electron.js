// =============================================================
// PRELOAD: the only bridge between the page and main (same rules as Phase 1)
// Each function is one specific action. The page never gets ipcRenderer.
// =============================================================
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lab', {
  info: () => ipcRenderer.invoke('lab:info'),
  asarTests: () => ipcRenderer.invoke('lab:asar-tests'),
  sqlite: () => ipcRenderer.invoke('lab:sqlite'),
  openFolder: (key) => ipcRenderer.invoke('lab:open-folder', key),

  update: {
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    /** Subscribe to updater events. Returns a function that unsubscribes. */
    onEvent: (callback) => {
      const listener = (_e, event) => callback(event);
      ipcRenderer.on('update:event', listener);
      return () => ipcRenderer.removeListener('update:event', listener);
    },
  },
});
