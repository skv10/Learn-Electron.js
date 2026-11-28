const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('storageApi', {
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (key, value) => ipcRenderer.invoke('settings:set', key, value),
    reset: () => ipcRenderer.invoke('settings:reset'),
    openFile: () => ipcRenderer.invoke('settings:open-file'),
    onChanged: (cb) => {
      const listener = (_e, values) => cb(values);
      ipcRenderer.on('settings:changed', listener);
      return () => ipcRenderer.removeListener('settings:changed', listener);
    },
  },
  tasks: {
    list: (search) => ipcRenderer.invoke('tasks:list', search),
    add: (title, priority) => ipcRenderer.invoke('tasks:add', title, priority),
    toggle: (id) => ipcRenderer.invoke('tasks:toggle', id),
    remove: (id) => ipcRenderer.invoke('tasks:delete', id),
    clear: () => ipcRenderer.invoke('tasks:clear'),
    bulk: (useTransaction) => ipcRenderer.invoke('tasks:bulk', useTransaction),
  },
  where: () => ipcRenderer.invoke('storage:where'),
});
