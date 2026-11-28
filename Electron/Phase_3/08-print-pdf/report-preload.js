// Preload for the HIDDEN report window: receive data, say when rendered.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('reportApi', {
  onData: (cb) => ipcRenderer.once('report:data', (_e, data) => cb(data)),
  rendered: () => ipcRenderer.send('report:rendered'),
});
