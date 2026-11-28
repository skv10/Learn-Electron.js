// =============================================================
// PRELOAD: the bridge between the page and the main process.
//
// GOLDEN RULE: expose small, specific FUNCTIONS. Never expose
// ipcRenderer itself, or any page code (including an XSS attack)
// could send ANY message on ANY channel.
//
//   ❌ contextBridge.exposeInMainWorld('ipc', ipcRenderer)
//   ✅ contextBridge.exposeInMainWorld('api', { add: (a, b) => ipcRenderer.invoke('math:add', a, b) })
// =============================================================
const { contextBridge, ipcRenderer } = require('electron');

// Helper for Pattern 3: subscribe to a main->renderer channel.
// Returns an UNSUBSCRIBE function so the page can clean up. In Angular
// you'll call it in ngOnDestroy (or wrap it in an Observable's teardown,
// like the RxJS exercise in Phase 0).
function subscribe(channel, callback) {
  // Do NOT pass the raw `event` to the page; it contains `event.sender`
  // which would leak access to ipcRenderer.
  const listener = (_event, ...args) => callback(...args);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('api', {
  // Pattern 1: invoke -> returns a Promise
  add: (a, b) => ipcRenderer.invoke('math:add', a, b),
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  slowTask: (ms) => ipcRenderer.invoke('task:slow', ms),

  // Pattern 2: send -> returns nothing
  log: (level, message) => ipcRenderer.send('log:message', level, message),
  setTitle: (title) => ipcRenderer.send('window:set-title', title),

  // Pattern 3: listen for pushes from main
  startProgress: () => ipcRenderer.send('progress:start'),
  onProgress: (cb) => subscribe('progress:update', cb),
  onProgressDone: (cb) => subscribe('progress:done', cb),
  onClockTick: (cb) => subscribe('clock:tick', cb),
});
