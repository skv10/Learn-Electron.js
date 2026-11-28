// =============================================================
// 02 - Process Model: 1 main process, N renderer processes
// Run: npm run process
//
// Opens TWO windows. Each window is a separate renderer process with
// its own PID, but they share ONE main process.
// =============================================================
const { app, BrowserWindow } = require('electron');
const path = require('path');

// process.type tells you which kind of process you are in:
//   'browser'  -> main process (confusing name, but that's Electron's term)
//   'renderer' -> a web page
console.log(`[main] I am the MAIN process. type=${process.type} pid=${process.pid}`);

function createWindow(name, x) {
  const win = new BrowserWindow({
    width: 560,
    height: 640,
    x,
    y: 80,
    title: `Window ${name}`,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      // The preload script runs in the renderer process BEFORE the page.
      // It is the only place where page code can be given safe access
      // to Electron features.
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Pass data to the page through the URL query string (?name=A)
  win.loadFile(path.join(__dirname, 'index.html'), { query: { name } });

  // Forward renderer console.log() output to this terminal, so you can see
  // both processes' logs in one place. (Normally renderer logs only show
  // up in DevTools.)
  win.webContents.on('console-message', (event) => {
    console.log(`[renderer ${name}] ${event.message}`);
  });

  win.webContents.once('did-finish-load', () => {
    const rendererPid = win.webContents.getOSProcessId();
    console.log(`[main] Window ${name} loaded in renderer process pid=${rendererPid}`);
  });
}

app.whenReady().then(() => {
  createWindow('A', 60);
  createWindow('B', 640);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Open Task Manager -> Details tab, sort by name, and find electron.exe.
//    Match the PIDs printed in the terminal. You'll also see GPU and utility
//    processes that Chromium starts on its own.
// 2. In Window A's DevTools console (Ctrl+Shift+I) run:  location.reload()
//    Only that renderer restarts; the main process and Window B are unaffected.
// 3. In DevTools run:  window.processInfo.pid = 1
//    Then read it again. contextBridge objects are frozen copies, so the
//    page cannot tamper with them.
