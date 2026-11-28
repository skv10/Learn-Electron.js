// The page gets exactly 4 abilities, and none of them takes a file path.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fileApi', {
  open: () => ipcRenderer.invoke('file:open'),
  save: (content) => ipcRenderer.invoke('file:save', content),
  saveAs: (content) => ipcRenderer.invoke('file:save-as', content),
  confirmDiscard: () => ipcRenderer.invoke('dialog:confirm-discard'),
});
