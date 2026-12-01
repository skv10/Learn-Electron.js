// Preload for the small child windows of lesson 03.
// ?kind=leaky → the leaky channel (one listener PER window in main)
// ?kind=clean → the clean channel (ONE listener for all windows)
const { contextBridge, ipcRenderer } = require('electron');

const kind = new URLSearchParams(location.search).get('kind');
contextBridge.exposeInMainWorld('child', {
  hello: () => ipcRenderer.send(kind === 'leaky' ? 'child:hello' : 'child:hello-clean'),
  onTick: (cb) => ipcRenderer.on('child:tick', (_e, t) => cb(t)),
});
