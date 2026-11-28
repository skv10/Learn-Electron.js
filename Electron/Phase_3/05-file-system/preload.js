const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('fsApi', {
  paths: () => ipcRenderer.invoke('paths:get'),
  list: () => ipcRenderer.invoke('notes:list'),
  read: (name) => ipcRenderer.invoke('notes:read', name),
  write: (name, content) => ipcRenderer.invoke('notes:write', name, content),
  remove: (name) => ipcRenderer.invoke('notes:delete', name),
  openFolder: () => ipcRenderer.invoke('notes:open-folder'),
  reveal: (name) => ipcRenderer.invoke('notes:reveal', name),

  // Drag IN: the page hands us a File object from the drop event. Only the
  // preload can turn it into a real path (File.path was removed in Electron 32).
  importDropped: (file) => ipcRenderer.invoke('file:import', webUtils.getPathForFile(file)),
  // Drag OUT
  startDrag: (name) => ipcRenderer.send('file:drag-out', name),

  onChanged: (cb) => {
    const listener = (_e, info) => cb(info);
    ipcRenderer.on('notes:changed', listener);
    return () => ipcRenderer.removeListener('notes:changed', listener);
  },
});
