const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dialogApi', {
  open: (kind) => ipcRenderer.invoke('dialog:open', kind),
  save: () => ipcRenderer.invoke('dialog:save'),
  message: (kind) => ipcRenderer.invoke('dialog:message', kind),
  errorBox: () => ipcRenderer.invoke('dialog:error-box'),
  notModal: () => ipcRenderer.invoke('dialog:not-modal'),
  async: () => ipcRenderer.invoke('dialog:async'),
  sync: () => ipcRenderer.invoke('dialog:sync'),
  setDirty: (dirty) => ipcRenderer.send('doc:dirty', dirty),
  onTick: (cb) => {
    const listener = (_e, n) => cb(n);
    ipcRenderer.on('main:tick', listener);
    return () => ipcRenderer.removeListener('main:tick', listener);
  },
});
