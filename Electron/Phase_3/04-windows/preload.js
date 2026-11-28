// Shared by the main window AND every child window (they load the same preload).
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const listener = (_e, value) => cb(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('winApi', {
  open: (kind) => ipcRenderer.invoke('win:open', kind),
  whoami: () => ipcRenderer.invoke('win:whoami'),
  list: () => ipcRenderer.invoke('windows:list'),
  sendTo: (id, text) => ipcRenderer.invoke('win:send-to', id, text),
  control: (action) => ipcRenderer.send('win:control', action),
  getState: () => ipcRenderer.invoke('state:get'),
  resetState: () => ipcRenderer.invoke('state:reset'),

  onList: (cb) => subscribe('windows:list', cb),
  onMessage: (cb) => subscribe('win:message', cb),
  onMaximized: (cb) => subscribe('win:maximized', cb),
  onStateSaved: (cb) => subscribe('state:saved', cb),
});
