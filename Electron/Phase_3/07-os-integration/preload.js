const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);

contextBridge.exposeInMainWorld('osApi', {
  protocolStatus: invoke('protocol:status'),
  registerProtocol: invoke('protocol:register'),
  unregisterProtocol: invoke('protocol:unregister'),
  testDeepLink: invoke('protocol:test'),

  openUrl: invoke('shell:open-url'),
  openUserData: invoke('shell:open-userdata'),
  fileDemo: invoke('shell:file-demo'),
  beep: invoke('shell:beep'),

  clipboardWrite: invoke('clipboard:write'),
  clipboardRead: invoke('clipboard:read'),
  clipboardScreenshot: invoke('clipboard:screenshot'),
  clipboardClear: invoke('clipboard:clear'),

  toggleHotkey: invoke('hotkey:toggle'),
  systemInfo: invoke('system:info'),

  onEvent: (cb) => {
    const listener = (_e, payload) => cb(payload);
    ipcRenderer.on('os:event', listener);
    return () => ipcRenderer.removeListener('os:event', listener);
  },
});
