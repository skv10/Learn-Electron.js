const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const listener = (_e, value) => cb(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('offlineApi', {
  list: () => ipcRenderer.invoke('notes:list'),
  add: (text) => ipcRenderer.invoke('notes:add', text),
  syncNow: () => ipcRenderer.invoke('sync:now'),
  status: () => ipcRenderer.invoke('sync:status'),
  setServerMode: (mode) => ipcRenderer.invoke('server:mode', mode),
  reset: () => ipcRenderer.invoke('client:reset'),
  onStatus: (cb) => subscribe('sync:status', cb),
  onNotesUpdated: (cb) => subscribe('notes:updated', cb),
});
