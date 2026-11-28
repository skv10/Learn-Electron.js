// =============================================================
// PRELOAD SCRIPT
// - Runs inside the RENDERER process, before the web page loads.
// - Has a small set of Electron APIs (contextBridge, ipcRenderer) and a
//   limited `process` object. Because the window is sandboxed, it can
//   NOT require('fs') or other Node modules.
// - Lives in an ISOLATED world: its variables are invisible to the page.
//   The only way to give the page something is contextBridge.
// =============================================================
const { contextBridge } = require('electron');

const secretInsidePreload = 'the page can never see this variable';

console.log(`preload running. type=${process.type} pid=${process.pid}`);

// exposeInMainWorld('processInfo', {...}) creates window.processInfo in the page
contextBridge.exposeInMainWorld('processInfo', {
  type: process.type,            // 'renderer'
  pid: process.pid,              // this renderer's OS process id
  sandboxed: process.sandboxed,  // true
  contextIsolated: process.contextIsolated, // true
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    v8: process.versions.v8,
  },
});
