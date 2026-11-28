// =============================================================
// 01 - Hello Window: app lifecycle + BrowserWindow
// Run: npm run hello
//
// This file runs in the MAIN process (Node.js). Watch the TERMINAL:
// the numbered logs show the order in which lifecycle events fire.
// =============================================================
const { app, BrowserWindow } = require('electron');
const path = require('path');

console.log('[main] 1) main.js started');
console.log(`[main]    Electron ${process.versions.electron} | Node ${process.versions.node} | Chrome ${process.versions.chrome}`);

function createWindow() {
  // A BrowserWindow is a native OS window that hosts a Chromium page.
  // Each window gets its own RENDERER process.
  const win = new BrowserWindow({
    width: 900,
    height: 600,
    minWidth: 500,
    minHeight: 400,
    title: 'Hello Electron',
    backgroundColor: '#1e1e2e', // avoids a white flash before the page paints
    show: false,                // don't show until the page is ready (see 'ready-to-show')
    // webPreferences: we use the SECURE DEFAULTS here
    // (contextIsolation: true, nodeIntegration: false, sandbox: true).
    // Exercise 04 sets them explicitly and explains each one.
    //frame: false            // set to false to hide the title bar (exercise 02)
  });

  // Load a local HTML file. In your Angular project this becomes:
  //   dev:  win.loadURL('http://localhost:4200')
  //   prod: win.loadFile(path.join(__dirname, '../dist/<app>/browser/index.html'))
  win.loadFile(path.join(__dirname, 'index.html'));

  win.webContents.on('did-finish-load', () => console.log('[main] 4) page finished loading'));

  win.once('ready-to-show', () => {
    console.log('[main] 5) ready-to-show: now showing the window');
    win.show();
  });

  win.on('resize', () => {
    const [w, h] = win.getSize();
    console.log(`[main]    window resized to ${w}x${h}`);
  });

  win.on('closed', () => console.log('[main] 6) window closed'));

  console.log('[main] 3) BrowserWindow created (still hidden)');
}

// 'ready' fires once Electron has initialised. You CANNOT create
// windows before this. app.whenReady() is the Promise version.
app.whenReady().then(() => {
  console.log('[main] 2) app is ready');
  createWindow();
  //createWindow(); // try creating a second window. How many renderer processes do you see in Task Manager?

  // macOS: clicking the dock icon with no windows open should re-create one.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Windows/Linux convention: quit when the last window closes.
// macOS convention: the app stays alive in the dock.
app.on('window-all-closed', () => {
  console.log('[main] 7) all windows closed');
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => console.log('[main] 8) before-quit (good place to save state)'));
app.on('will-quit', () => console.log('[main] 9) will-quit: bye!'));

// 🧪 TRY IT
// 1. Change `show: false` to `show: true` and remove the 'ready-to-show'
//    handler. Do you notice the window appearing before the content?
// 2. Add `frame: false` to the options. What happens to the title bar?
// 3. Call createWindow() twice. How many renderer processes do you see in
//    Task Manager (look for "Electron" under the terminal process)?
