// The page gets: menu pushes in, state reports out, one context-menu request.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('menuApi', {
  // main → page (pattern 3). Returns an unsubscribe function.
  onMenuAction: (cb) => {
    const listener = (_e, payload) => cb(payload); // don't leak the raw event
    ipcRenderer.on('menu:action', listener);
    return () => ipcRenderer.removeListener('menu:action', listener);
  },
  // page → main (pattern 2)
  setDirty: (dirty) => ipcRenderer.send('doc:set-dirty', dirty),
  addRecent: (name) => ipcRenderer.send('recent:add', name),
  // page → main → page (pattern 1): resolves with the chosen action or null
  showItemMenu: (item) => ipcRenderer.invoke('context:item', item),
});
