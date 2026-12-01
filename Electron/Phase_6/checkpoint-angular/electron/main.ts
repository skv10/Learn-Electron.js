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
//
// ★ PHASE 3 CHECKPOINT additions (search for "PHASE 3"):
//   - a native application menu        → menu.ts
//   - a tray icon                       → tray.ts
//   - saving files to disk              → 'file:save' / 'file:save-as' below
//   - close to tray + "unsaved changes?" on quit
//
// ★ PHASE 5 additions (search for "PHASE 5"):
//   - crashReporter + electron-log, started first   → diagnostics.ts
//   - console.* replaced by the log (lands in main.log)
//   - pure logic moved out so it can be unit-tested  → main-logic.ts
//   - the page crashing → logged + reloaded ('render-process-gone')
// =============================================================
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell, utilityProcess } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AppInfo, LoadMode, MenuCommand, OpenedFile, SavedFile, TextStats } from './electron-api';
import { buildAppMenu, setSaveEnabled } from './menu';
import { AppTray } from './tray';
import { mainLog, startDiagnostics } from './diagnostics'; // PHASE 5
import { checkContent, parseDocState, windowTitle, type DocState } from './main-logic'; // PHASE 5

// PHASE 5: before ANYTHING else happens, so early crashes and errors are recorded.
startDiagnostics();

// ---------- Where things are ----------
// __dirname is dist-electron/ at runtime (the COMPILED file's folder),
// not electron/. Everything is resolved relative to that.
// PHASE 4: packaged, __dirname is ...\resources\app.asar\dist-electron, and
// the Angular build is packed next to it, so this same line still works.
const DIST_DIR = path.join(__dirname, '..', 'dist', 'phase-6-checkpoint', 'browser');
const DEV_URL = 'http://localhost:4200';
const PROTOCOL_ORIGIN = 'app://bundle';

const mode: LoadMode = process.argv.includes('--dev')
  ? 'dev'
  : process.argv.includes('--protocol')
    ? 'protocol'
    : 'file';

let mainWindow: BrowserWindow | null = null;
let loadedFrom = '';

// ---------- PHASE 3: desktop state, owned by MAIN ----------
/** The file Save writes to. Set only by main (from a dialog), never by the page. */
let currentFilePath: string | null = null;
/** What Angular last told us about the document. */
let doc: DocState = { dirty: false, name: null };
let pageTitle = 'Angular in Electron';
let tray: AppTray | null = null;
let closeToTray = true;
let isQuitting = false;

function showWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** Menu + tray → Angular (IPC pattern 3). The window comes forward first. */
function sendCommand(command: MenuCommand): void {
  if (!mainWindow) return;
  showWindow();
  mainWindow.webContents.send('menu:command', command);
}

function updateTitle(): void {
  if (!mainWindow) return;
  mainWindow.setTitle(windowTitle(doc, pageTitle, mode)); // PHASE 5: unit-tested in main-logic.test.ts
  mainWindow.setDocumentEdited(doc.dirty); // macOS: dot in the close button
}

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
    title: `${app.getName()} ${app.getVersion()} [${mode}]`, // PHASE 4: name + version come from package.json
    backgroundColor: '#1e1e2e',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), // the COMPILED preload
      contextIsolation: true, // defaults, written out so you can see them
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    // PHASE 6: startup time, in every user's log (lesson 01). The E2E
    // startup-budget test reads this line. performance.now() = ms since start.
    mainLog.info(`first screen after ${Math.round(performance.now())} ms`);
  });

  // PHASE 3: Angular's router sets document.title on every navigation. Keep
  // its text, but add the document name and the unsaved-changes dot.
  mainWindow.on('page-title-updated', (event, title) => {
    event.preventDefault();
    pageTitle = title;
    updateTitle();
  });

  // PHASE 3: ✕ hides to the tray. Quitting (tray/menu Quit, Ctrl+Q) asks
  // about unsaved changes first. Exercise 02 + exercise 03 together.
  mainWindow.on('close', (event) => {
    if (!isQuitting && closeToTray) {
      event.preventDefault();
      mainWindow?.hide();
      return;
    }
    if (doc.dirty && mainWindow) {
      event.preventDefault(); // decide synchronously, ask asynchronously
      isQuitting = false; // the quit is on hold until the user answers
      void dialog
        .showMessageBox(mainWindow, {
          type: 'warning',
          message: `Discard changes to "${doc.name ?? 'Untitled'}"?`,
          detail: 'Your changes will be lost. Cancel, then use File → Save to keep them.',
          buttons: ['Discard and quit', 'Cancel'],
          defaultId: 1,
          cancelId: 1,
          noLink: true,
        })
        .then(({ response }) => {
          if (response === 0) {
            doc = { ...doc, dirty: false };
            app.quit(); // try again; this time nothing is dirty
          }
        });
    }
  });
  mainWindow.on('show', () => tray?.refresh());
  mainWindow.on('hide', () => tray?.refresh());

  // Security from Phase 1: stay on our own pages, send links to the browser.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url)) {
      mainLog.warn(`blocked navigation to ${url}`);
      event.preventDefault();
    }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return { action: 'deny' };
  });

  // Log renderer crashes / failed loads: the #1 way to debug a white
  // screen when DevTools isn't open. PHASE 5: to the log FILE, not just the
  // terminal (an installed app has no terminal).
  mainWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    mainLog.error(`did-fail-load ${code} ${desc} → ${url}`);
  });
  // PHASE 5: the page process died (crash, out of memory, killed). The window
  // stays but shows nothing. Log it and reload, so the user isn't left with
  // a blank window. Unsaved text is lost, which is why the log matters.
  mainWindow.webContents.on('render-process-gone', (_e, details) => {
    mainLog.error('renderer gone', details);
    if (details.reason !== 'clean-exit') mainWindow?.webContents.reload();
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
    currentFilePath = filePath; // PHASE 3: Save writes back here
    return {
      path: filePath,
      name: path.basename(filePath),
      size: stat.size,
      content: await fs.promises.readFile(filePath, 'utf-8'),
    };
  });

  // ---------- PHASE 3: saving to disk ----------
  ipcMain.handle('file:save', async (event, content: unknown): Promise<SavedFile | null> => {
    assertTrustedSender(event);
    const text = checkContent(content);
    if (!currentFilePath) return saveAs(event, text); // first save → ask where
    return writeFile(currentFilePath, text);
  });

  ipcMain.handle('file:save-as', async (event, content: unknown): Promise<SavedFile | null> => {
    assertTrustedSender(event);
    return saveAs(event, checkContent(content));
  });

  // PHASE 6: heavy work → a utility process (lesson 02). One process per
  // request keeps the code simple; a busy app would keep one alive and reuse it.
  ipcMain.handle('doc:analyze', async (event, content: unknown): Promise<TextStats> => {
    assertTrustedSender(event);
    return analyzeInUtilityProcess(checkContent(content));
  });

  // "New document": forget the path, so the next Save asks where.
  ipcMain.on('file:forget', (event) => {
    try {
      assertTrustedSender(event);
    } catch {
      return;
    }
    currentFilePath = null;
  });

  // Angular reports the document state; main updates menu, tray and title.
  ipcMain.on('doc:state', (event, state: unknown) => {
    try {
      assertTrustedSender(event);
    } catch {
      return;
    }
    doc = parseDocState(state); // PHASE 5: unit-tested in main-logic.test.ts
    setSaveEnabled(doc.dirty);
    tray?.refresh(doc);
    updateTitle();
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

// ---------- PHASE 3: file helpers (checkContent moved to main-logic.ts in PHASE 5) ----------
async function saveAs(event: IpcMainInvokeEvent, content: string): Promise<SavedFile | null> {
  const win = BrowserWindow.fromWebContents(event.sender);
  const options: Electron.SaveDialogOptions = {
    title: 'Save document',
    defaultPath: currentFilePath ?? path.join(app.getPath('documents'), 'untitled.txt'),
    filters: [
      { name: 'Text', extensions: ['txt', 'md'] },
      { name: 'All files', extensions: ['*'] },
    ],
  };
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return null;
  currentFilePath = result.filePath;
  return writeFile(result.filePath, content);
}

/** PHASE 6: run analyzeText() in its own process and wait for the answer. */
function analyzeInUtilityProcess(text: string): Promise<TextStats> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(path.join(__dirname, 'analyze-worker.js'), [], {
      serviceName: 'Angular Desk analyzer', // shown as `name` in app.getAppMetrics()
    });
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Analysis took longer than 30 s'));
    }, 30_000);
    child.once('message', (msg: { ok: boolean; stats?: TextStats; error?: string }) => {
      clearTimeout(timeout);
      child.kill();
      if (msg.ok && msg.stats) {
        mainLog.info(`analyzed ${msg.stats.chars} chars in ${msg.stats.tookMs} ms (utility process)`);
        resolve(msg.stats);
      } else reject(new Error(msg.error ?? 'analysis failed'));
    });
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`analyzer exited with code ${code}`)); // no effect if already resolved
    });
    child.postMessage({ text });
  });
}

/** Atomic write (exercise 05): temp file + rename, never a half-written file. */
async function writeFile(filePath: string, content: string): Promise<SavedFile> {
  const tmp = `${filePath}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, content, 'utf-8');
  await fs.promises.rename(tmp, filePath);
  mainLog.info(`saved ${Buffer.byteLength(content)} bytes to ${filePath}`);
  return { path: filePath, name: path.basename(filePath), size: Buffer.byteLength(content) };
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
  mainLog.info(`mode=${mode}  dist=${DIST_DIR}`);
  registerAppProtocol();
  registerIpc();
  createWindow();
  startClock();

  // PHASE 3: menu + tray. Both only SEND commands; Angular does the work.
  buildAppMenu({
    getWindow: () => mainWindow,
    send: sendCommand,
    closeToTray,
    onCloseToTrayChange: (value) => (closeToTray = value),
  });
  tray = new AppTray({
    isWindowVisible: () => mainWindow?.isVisible() ?? false,
    showWindow,
    hideWindow: () => mainWindow?.hide(),
    send: sendCommand,
    quit: () => app.quit(),
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// PHASE 3: app.quit() first tries to close every window. This flag tells
// the 'close' handler "really close now" instead of hiding to the tray.
app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT (from Phase 2)
// 1. In registerAppProtocol(), delete the SPA fallback (always serve
//    filePath). Run `npm run prod:protocol`, go to "Routing", open a detail
//    page, press Ctrl+R. What do you get, and why?
// 2. Change DEV_URL to port 4300 and run `npm start` with `ng serve --port 4300`
//    (and the matching wait-on URL). Which 3 places had to change?
//
// 🧪 TRY IT (Phase 3 checkpoint)
// 3. Type in the Editor, then close the window with ✕: it hides to the tray.
//    Choose Quit from the tray: you're asked about unsaved changes.
//    Untick File → Close to Tray and close with ✕ again. Same question?
// 4. Turn the quit question into Save / Don't save / Cancel. "Save" must ask
//    Angular for the content (push a 'save' command), wait for the save to
//    finish, THEN quit. Why can't main just save by itself?
// 5. Add "Open Recent" to the File menu (exercise 01): keep the last 5 paths
//    in main, rebuild the menu when one is added. Add an 'open-path'
//    MenuCommand to electron-api.ts first and let the compiler guide you.
// 6. Remember the window size/position (exercise 04) and closeToTray
//    (exercise 06, electron-store) across restarts.
