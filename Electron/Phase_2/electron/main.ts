// =============================================================
// MAIN PROCESS for the Angular app.
// Compiled to dist-electron/main.js (package.json "main" points there).
//
// It can load Angular in 3 ways. Pick one with a CLI flag:
//
//   electron . --dev        → http://localhost:4200     (ng serve, live reload)
//   electron .              → file://.../index.html     (production build)
//   electron . --protocol   → app://bundle/             (production build,
//                                                         custom protocol)
//
// The npm scripts in package.json pass the right flag for you.
// =============================================================
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AppInfo, LoadMode, OpenedFile } from './electron-api';

// ---------- Where things are ----------
// __dirname is dist-electron/ at runtime (the COMPILED file's folder),
// not electron/. Everything is resolved relative to that.
const DIST_DIR = path.join(__dirname, '..', 'dist', 'phase-2-angular-electron', 'browser');
const DEV_URL = 'http://localhost:4200';
const PROTOCOL_ORIGIN = 'app://bundle';

const mode: LoadMode = process.argv.includes('--dev')
  ? 'dev'
  : process.argv.includes('--protocol')
    ? 'protocol'
    : 'file';

let mainWindow: BrowserWindow | null = null;
let loadedFrom = '';

// ---------- Custom protocol (gotcha #1, option B) ----------
// Must be registered BEFORE the app is ready. "standard" makes app://
// behave like http:// (real origin, relative URLs, localStorage, cookies);
// "secure" treats it like https://.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function registerAppProtocol(): void {
  // Every request to app://bundle/<something> lands here. We answer it
  // with a file from DIST_DIR, which makes us a tiny web server.
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const relative = decodeURIComponent(pathname).replace(/^\/+/, '');
    let filePath = path.normalize(path.join(DIST_DIR, relative));

    // SECURITY: never serve anything outside the dist folder (../../ tricks).
    if (filePath !== DIST_DIR && !filePath.startsWith(DIST_DIR + path.sep)) {
      return new Response('Forbidden', { status: 403 });
    }

    // SPA FALLBACK: /files or /routing/detail/7 aren't real files. Serve
    // index.html and let the Angular router read the URL. This is exactly
    // what nginx's `try_files $uri /index.html` does for web deployments.
    // Paths with an extension (main-ABC.js, styles.css) are real files: if
    // one is missing, a 404 is more honest than HTML pretending to be JS.
    if (path.extname(relative) === '') {
      filePath = path.join(DIST_DIR, 'index.html');
    } else if (!fs.existsSync(filePath)) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });
}

// ---------- Loading Angular ----------
async function loadAngular(win: BrowserWindow): Promise<void> {
  const indexHtml = path.join(DIST_DIR, 'index.html');

  if (mode === 'dev') {
    loadedFrom = DEV_URL;
    await win.loadURL(DEV_URL);
    win.webContents.openDevTools({ mode: 'right' });
    return;
  }

  if (!fs.existsSync(indexHtml)) {
    dialog.showErrorBox(
      'Angular build not found',
      `Expected:\n${indexHtml}\n\nRun "npm run build" first (or use "npm start" for dev mode).`,
    );
    app.quit();
    return;
  }

  if (mode === 'protocol') {
    loadedFrom = `${PROTOCOL_ORIGIN}/`;
    await win.loadURL(loadedFrom);
  } else {
    loadedFrom = pathToFileURL(indexHtml).toString();
    await win.loadFile(indexHtml);
  }
}

/** Is this URL one of OUR pages (and not some site we navigated to)? */
function isAppUrl(url: string): boolean {
  if (mode === 'dev') return url.startsWith(DEV_URL + '/') || url === DEV_URL;
  if (mode === 'protocol') return url.startsWith(PROTOCOL_ORIGIN + '/');
  return url.startsWith(pathToFileURL(DIST_DIR).toString());
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    title: `Angular in Electron [${mode}]`,
    backgroundColor: '#1e1e2e',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), // the COMPILED preload
      contextIsolation: true, // defaults, written out so you can see them
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.once('ready-to-show', () => mainWindow?.show());

  // Security from Phase 1: stay on our own pages, send links to the browser.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      console.warn(`[main] blocked navigation to ${url}`);
      event.preventDefault();
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // Log renderer crashes / failed loads to the terminal: the #1 way to
  // debug a white screen when DevTools isn't open.
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error(`[main] did-fail-load ${code} ${desc} → ${url}`);
  });
  mainWindow.webContents.on('console-message', (details) => {
    if (details.level === 'error') console.error(`[renderer] ${details.message}`);
  });

  mainWindow.on('closed', () => (mainWindow = null));
  void loadAngular(mainWindow);
}

// ---------- IPC handlers ----------
/** Phase 1 rule: check WHO is calling before doing anything. */
function assertTrustedSender(event: IpcMainInvokeEvent | IpcMainEvent): void {
  const url = event.senderFrame?.url ?? '';
  if (!isAppUrl(url)) throw new Error(`Untrusted IPC sender: ${url}`);
}

function registerIpc(): void {
  ipcMain.handle('app:get-info', (event): AppInfo => {
    assertTrustedSender(event);
    return {
      mode,
      loadedFrom,
      versions: {
        electron: process.versions.electron,
        chrome: process.versions.chrome,
        node: process.versions.node,
      },
      platform: process.platform,
      userData: app.getPath('userData'),
    };
  });

  ipcMain.handle('file:open', async (event): Promise<OpenedFile | null> => {
    assertTrustedSender(event);
    const win = BrowserWindow.fromWebContents(event.sender);
    const options: Electron.OpenDialogOptions = {
      title: 'Open a text file',
      properties: ['openFile'],
      filters: [
        { name: 'Text', extensions: ['txt', 'md', 'json', 'ts', 'js', 'html', 'css', 'log'] },
        { name: 'All files', extensions: ['*'] },
      ],
    };
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;

    // Main chose the path (via the dialog), so the renderer can't ask for
    // C:\Windows\... directly. Same idea as the Phase 1 checkpoint.
    const filePath = result.filePaths[0];
    const stat = await fs.promises.stat(filePath);
    if (stat.size > 1024 * 1024) throw new Error(`File is ${stat.size} bytes; the limit is 1 MB`);
    return {
      path: filePath,
      name: path.basename(filePath),
      size: stat.size,
      content: await fs.promises.readFile(filePath, 'utf-8'),
    };
  });

  // Pattern 2 + 3: renderer says "start", main pushes progress back.
  let exportTimer: NodeJS.Timeout | undefined;
  ipcMain.on('export:start', (event) => {
    try {
      assertTrustedSender(event);
    } catch {
      return;
    }
    clearInterval(exportTimer);
    let percent = 0;
    exportTimer = setInterval(() => {
      percent += 5;
      if (!event.sender.isDestroyed()) event.sender.send('export:progress', percent);
      if (percent >= 100) clearInterval(exportTimer);
    }, 150);
  });
}

/** Push the time to the window every second (used by the Zone.js lesson). */
function startClock(): void {
  setInterval(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('clock:tick', new Date().toLocaleTimeString());
    }
  }, 1000);
}

// ---------- App lifecycle ----------
app.whenReady().then(() => {
  console.log(`[main] mode=${mode}  dist=${DIST_DIR}`);
  registerAppProtocol();
  registerIpc();
  createWindow();
  startClock();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Add an IPC handler 'file:save' (showSaveDialog + writeFile). Add it to
//    electron-api.ts FIRST, then watch preload.ts and electron.service.ts
//    fail to compile until you implement it on both sides.
// 2. In registerAppProtocol(), delete the SPA fallback (always serve
//    filePath). Run `npm run prod:protocol`, go to "Routing", open a detail
//    page, press Ctrl+R. What do you get, and why?
// 3. Change DEV_URL to port 4300 and run `npm start` with `ng serve --port 4300`
//    (and the matching wait-on URL). Which 3 places had to change?
//    Tip: real projects read these from one constant or an env var.
