// =============================================================
// 03 - IPC (Inter-Process Communication): the 3 patterns
// Run: npm run ipc
//
//  Pattern 1: Renderer -> Main, with a reply  (invoke / handle)   ← use 90% of the time
//  Pattern 2: Renderer -> Main, one-way       (send / on)
//  Pattern 3: Main -> Renderer, push events   (webContents.send / on)
//
// Channel names like 'math:add' are just strings. A "domain:action"
// naming style keeps them organised.
// =============================================================
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

let mainWindow;

// ---------- Pattern 1: invoke / handle (request -> response) ----------
// Whatever you RETURN (or the Promise resolves to) is sent back to the
// renderer. If you THROW, the renderer's Promise rejects.

ipcMain.handle('math:add', (event, a, b) => {
  // Always validate input from the renderer. Treat it like data from the internet.
  if (typeof a !== 'number' || typeof b !== 'number') {
    throw new Error('add() expects two numbers');
  }
  console.log(`[main] math:add(${a}, ${b})`);
  return a + b;
});

ipcMain.handle('app:get-info', () => {
  // Only the main process can call these Electron/Node APIs
  return {
    appName: app.getName(),
    electron: process.versions.electron,
    platform: process.platform,
    userData: app.getPath('userData'),   // where your app should store its files
    documents: app.getPath('documents'),
    uptimeSec: Math.round(process.uptime()),
  };
});

ipcMain.handle('task:slow', async (event, ms) => {
  console.log(`[main] task:slow started (${ms} ms)`);
  if (ms > 3000) throw new Error(`Refusing to wait ${ms} ms (limit is 3000)`);
  await new Promise((resolve) => setTimeout(resolve, ms));
  return `Finished after ${ms} ms`;
});

// ---------- Pattern 2: send / on (fire-and-forget) ----------
// No reply. Good for logging, analytics, "window please minimise", etc.

ipcMain.on('log:message', (event, level, message) => {
  console.log(`[main] [${level.toUpperCase()}] from renderer: ${message}`);
});

ipcMain.on('window:set-title', (event, title) => {
  // event.sender is the webContents that sent the message
  const win = BrowserWindow.fromWebContents(event.sender);
  win?.setTitle(String(title).slice(0, 80));
});

// ---------- Pattern 3: main -> renderer (push) ----------
// The renderer asks to start a job; main pushes progress updates back.
let progressTimer = null;

ipcMain.on('progress:start', (event) => {
  clearInterval(progressTimer);
  let percent = 0;
  progressTimer = setInterval(() => {
    percent += 10;
    // event.sender.send(...) == mainWindow.webContents.send(...)
    event.sender.send('progress:update', percent);
    if (percent >= 100) {
      clearInterval(progressTimer);
      event.sender.send('progress:done', 'Export complete!');
    }
  }, 250);
});

// A push that does NOT start from the renderer: main sends the clock every 2s
function startClock() {
  setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('clock:tick', new Date().toLocaleTimeString());
    }
  }, 2000);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 820,
    height: 860,
    title: 'IPC Patterns',
    backgroundColor: '#1e1e2e',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  startClock();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Add a handler 'math:divide' that throws on divide-by-zero. Expose it in
//    preload.js and add a button in index.html / renderer.js.
// 2. Add 'app:get-path' that takes a name ('desktop', 'downloads', 'temp')
//    and returns app.getPath(name). Only allow those 3 names!
// 3. Click "Start export" twice quickly. What happens, and why does
//    clearInterval(progressTimer) at the top matter?
