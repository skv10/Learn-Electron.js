// Expose only narrow, purpose-built functions. Note what's NOT here:
// no generic "invoke(channel)", no ipcRenderer, no file paths.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('secureApi', {
  readSafeFile: (fileName) => ipcRenderer.invoke('safe:read-file', fileName),
  openLink: (url) => ipcRenderer.invoke('safe:open-link', url),
});
