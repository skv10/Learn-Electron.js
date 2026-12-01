// =============================================================
// PERF LAB · preload (sandboxed: only require('electron'))
// =============================================================
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('perfLab', {
  // Lesson 01
  getMarks: () => ipcRenderer.invoke('startup:marks'),
  rendererMark: (name) => ipcRenderer.send('startup:renderer-mark', name),
  useHeavyModule: () => ipcRenderer.invoke('heavy:use'),
  // Lesson 02
  ping: () => ipcRenderer.invoke('ping'),
  runJob: (mode, limit) => ipcRenderer.invoke('job:run', mode, limit),
  onJobProgress: (cb) => subscribe('job:progress', cb),
  onMetrics: (cb) => subscribe('metrics', cb),
  // Lesson 03
  cycleWindows: (kind, count) => ipcRenderer.invoke('windows:cycle', kind, count),
  windowStats: () => ipcRenderer.invoke('windows:stats'),
  forceGc: () => ipcRenderer.invoke('memory:gc'),
});
