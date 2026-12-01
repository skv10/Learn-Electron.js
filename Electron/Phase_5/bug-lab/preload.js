// =============================================================
// BUG LAB · preload (sandboxed: only require('electron') works here)
//
// Exposes window.bugLab. The other global you'll see in the page,
// window.__electronLog, does NOT come from this file: electron-log's own
// preload adds it (log.initialize() in main.js). Two preloads, one page.
// =============================================================
const { contextBridge, ipcRenderer } = require('electron');

/** main → page channel. Returns an unsubscribe function. */
function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('bugLab', {
  // Lesson 01
  summarize: (text) => ipcRenderer.invoke('stats:summarize', text),
  measureFolder: () => ipcRenderer.invoke('folder:measure'),

  // Lesson 02
  getInfo: () => ipcRenderer.invoke('app:info'),
  startClock: () => ipcRenderer.send('clock:start'),
  stopClock: () => ipcRenderer.send('clock:stop'),
  onTick: (callback) => subscribe('clock:tick', callback),

  // Lesson 04
  exportReport: (text) => ipcRenderer.invoke('report:export', text),

  // Lessons 05 + 06
  readLog: () => ipcRenderer.invoke('log:read'),
  listCrashDumps: () => ipcRenderer.invoke('crash:list'),
  trouble: (what) => ipcRenderer.send('trouble', what),
  // process.crash() is one of the few `process` methods a SANDBOXED
  // preload still has. It kills this renderer process natively, so the
  // crash reporter writes a real minidump. (Lab only, never ship this!)
  crashRenderer: () => process.crash(),
  onNotice: (callback) => subscribe('notice', callback),
});
