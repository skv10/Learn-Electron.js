const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, cb) {
  const listener = (_e, value) => cb(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('trayApi', {
  notify: (title, body, silent) => ipcRenderer.invoke('notify', { title, body, silent }),
  setStatus: (s) => ipcRenderer.invoke('tray:set-status', s),
  setCloseToTray: (v) => ipcRenderer.invoke('settings:close-to-tray', v),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  progress: () => ipcRenderer.invoke('taskbar:progress'),
  badge: (n) => ipcRenderer.invoke('taskbar:badge', n),
  flash: () => ipcRenderer.invoke('taskbar:flash'),

  onLog: (cb) => subscribe('main:log', cb),
  onStatus: (cb) => subscribe('tray:status', cb),
  onNotificationClicked: (cb) => subscribe('notification:clicked', cb),
});
