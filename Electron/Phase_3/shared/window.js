// =============================================================
// Phase 1 boilerplate, written ONCE so the Phase 3 exercises can focus on
// the new features. Every window made with createSecureWindow() follows the
// security rules from Phase 1, exercise 04:
//   contextIsolation + sandbox + no nodeIntegration, no navigation,
//   no popups, IPC only from our own pages.
//
// This file runs in the MAIN process. (A sandboxed preload can't require it,
// which is why every exercise still has its own small preload.js.)
// =============================================================
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

// ---------- Where userData lives ----------
// We start each exercise with `electron 01-menus/main.js`. There's no
// package.json next to that file, so Electron would call the app "Electron"
// and use %APPDATA%\Electron for userData, a folder EVERY unnamed Electron
// app shares. A packaged app gets its own folder from package.json's
// "name"/"productName". Here we set it explicitly, BEFORE anything reads it:
//   %APPDATA%\phase-3-desktop-features   (Windows)
app.setName('Phase 3 Desktop Features');
app.setPath('userData', path.join(app.getPath('appData'), 'phase-3-desktop-features'));

const PHASE3_DIR = path.join(__dirname, '..');
const PHASE3_URL = pathToFileURL(PHASE3_DIR).toString(); // file:///C:/.../Phase_3

/**
 * @param {string} dir      the exercise folder (pass __dirname)
 * @param {object} options  normal BrowserWindow options, plus:
 *   file:        page to load (default 'index.html')
 *   query:       ?key=value pairs for the page
 *   preload:     preload file in `dir` (default 'preload.js')
 *   showOnReady: show the window when it has painted (default true)
 */
function createSecureWindow(dir, options = {}) {
  const { file = 'index.html', query, preload = 'preload.js', showOnReady = true, webPreferences, ...rest } = options;

  const win = new BrowserWindow({
    width: 1000,
    height: 760,
    backgroundColor: '#1e1e2e',
    show: false,
    ...rest,
    webPreferences: {
      preload: path.join(dir, preload),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      ...webPreferences,
    },
  });

  if (showOnReady) win.once('ready-to-show', () => win.show());

  // Stay on our pages. Real links go to the user's browser.
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(PHASE3_URL)) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Renderer errors show up in the terminal too (Phase 2, gotcha #6).
  win.webContents.on('console-message', (details) => {
    if (details.level === 'error') console.error(`[renderer] ${details.message}`);
  });

  win.loadFile(path.join(dir, file), query ? { query } : undefined);
  return win;
}

/** Phase 1 rule 2: only accept IPC from our own file:// pages. */
function assertTrusted(event) {
  const url = event.senderFrame?.url ?? '';
  if (!url.startsWith(PHASE3_URL)) throw new Error(`Untrusted IPC sender: ${url}`);
}

module.exports = { createSecureWindow, assertTrusted, PHASE3_DIR };
