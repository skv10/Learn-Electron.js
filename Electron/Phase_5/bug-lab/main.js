// =============================================================
// BUG LAB · main process
//
// A small app with 4 planted bugs and a set of "make trouble" buttons.
// You'll use it to practise every Phase 5 tool:
//
//   lesson 01  debug THIS file (breakpoints in VS Code / chrome://inspect)
//   lesson 02  debug the renderer (DevTools)
//   lesson 03  unit-test the logic in lib/ (no Electron needed)
//   lesson 04  drive the whole app from Playwright (tests/e2e/)
//   lesson 05  electron-log: one log file for main AND renderer
//   lesson 06  crashReporter: minidumps when a process really crashes
//
//   npm start                 normal run
//   npm run debug             + --inspect=9229          (attach a debugger to main)
//   npm run debug:brk         + --inspect-brk=9229      (and pause on line 1)
//   npm run debug:renderer    + --remote-debugging-port=9223 (attach to the page)
//
// Environment variables (the E2E tests use them):
//   BUG_LAB_USER_DATA=<dir>   use a separate userData folder (clean state)
//   BUG_LAB_DEVTOOLS=1        open DevTools at start
// =============================================================
const { app, BrowserWindow, crashReporter, dialog, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const inspector = require('node:inspector');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const log = require('electron-log/main');

const { summarize } = require('./lib/stats');
const { folderSize } = require('./lib/folder-size');
const { restoreBounds } = require('./lib/window-state');

// ---------- 0. Paths, BEFORE anything reads them ----------
// Tests start the app with their own empty folder, so one test run can't
// see settings, logs or crash dumps from the last one.
if (process.env.BUG_LAB_USER_DATA) {
  app.setPath('userData', process.env.BUG_LAB_USER_DATA);
  // crashDumps defaults to <userData>/Crashpad, but it's resolved early,
  // so set it explicitly too. Must happen BEFORE crashReporter.start().
  app.setPath('crashDumps', path.join(process.env.BUG_LAB_USER_DATA, 'Crashpad'));
}

// ---------- 1. Crash reporting (lesson 06): as early as possible ----------
// A crash before this line produces no dump. uploadToServer: false keeps
// every dump on this machine (in app.getPath('crashDumps')). For real
// crash collection you'd set submitURL to a server you control, or use a
// service like Sentry; see lesson 06.
crashReporter.start({
  uploadToServer: false,
  // Attached to every dump. Small strings only (key ≤ 39 chars, value ≤ 127 chars).
  globalExtra: { lab: 'phase-5', appVersion: app.getVersion() },
});

// ---------- 2. Logging (lesson 05) ----------
// initialize() registers a tiny preload of electron-log's own in every
// session. That's what gives the page `window.__electronLog`, even though
// our own preload.js never mentions it.
log.initialize();
log.transports.file.level = 'info'; // file: info and above
log.transports.console.level = 'debug'; // terminal: everything except silly
// Lines from main carry the "(main)" scope (log.scope below). The page's
// lines start with "page:" because renderer.js writes them that way.
// (The {processType} format variable looked like the answer, but it says
//  "main" for renderer lines too: they're formatted after reaching main.)
// Rotation: past 1 MB, main.log is renamed to main.old.log (replacing the
// previous one) and a new main.log starts. So the log never grows forever.
log.transports.file.maxSize = 1024 * 1024;

// Log uncaught exceptions + unhandled promise rejections in MAIN (and errors
// that the renderer reports through __electronLog). showDialog: false
// because we show our own notice in the window instead.
log.errorHandler.startCatching({
  showDialog: false,
  onError({ error, processType }) {
    sendNotice('error', `${processType ?? 'main'}: ${error?.message ?? error} (logged)`);
    // Returning nothing = electron-log still logs it. Return false to skip logging.
  },
});
// Writes render-process-gone, child-process-gone, did-fail-load,
// preload-error, … to the log, for EVERY window. Free insight.
log.eventLogger.startLogging();

const mainLog = log.scope('main'); // lines look like "(main) message"

const INDEX_HTML = path.join(__dirname, 'index.html');
const INDEX_URL = pathToFileURL(INDEX_HTML).toString();
const WINDOW_STATE = () => path.join(app.getPath('userData'), 'window-state.json');

/** @type {BrowserWindow | null} */
let win = null;
/** A message to show once the page has (re)loaded, e.g. after a crash. */
let pendingNotice = null;

// ---------- The window ----------
function createWindow() {
  const bounds = restoreBounds(
    readJson(WINDOW_STATE()),
    screen.getAllDisplays().map((d) => d.workArea),
    { width: 1100, height: 860 },
  );

  win = new BrowserWindow({
    ...bounds,
    title: `${app.getName()} ${app.getVersion()}`,
    backgroundColor: '#1e1e2e',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.once('ready-to-show', () => win?.show());
  win.on('close', () => writeJson(WINDOW_STATE(), win.getBounds()));
  win.on('closed', () => (win = null));

  // ---- Lesson 06: when the page dies or freezes ----
  // 'render-process-gone' = the renderer process is GONE (crashed, killed,
  // out of memory). The window is still there, but it shows nothing. In a
  // real app: log it, then reload (or show an error page). Never ignore it.
  win.webContents.on('render-process-gone', (_event, details) => {
    mainLog.error('renderer gone', details); // { reason: 'crashed' | 'oom' | 'killed' | ..., exitCode }
    if (details.reason === 'clean-exit') return;
    pendingNotice = { kind: 'error', text: `The page crashed (reason: ${details.reason}, exit code ${details.exitCode}). It was reloaded.` };
    win?.webContents.reload();
  });
  // 'unresponsive' = the page is alive but stuck (an endless loop, a huge
  // synchronous job). Chromium only decides that when INPUT (a click, a key)
  // goes unanswered for about 15 s. No input = no event, however long the freeze.
  win.on('unresponsive', () => mainLog.warn('window unresponsive'));
  win.on('responsive', () => {
    mainLog.info('window responsive again');
    sendNotice('warn', 'The page was frozen for a while (see the log).');
  });

  win.webContents.on('did-finish-load', () => {
    if (pendingNotice) sendNotice(pendingNotice.kind, pendingNotice.text);
    pendingNotice = null;
  });

  if (process.env.BUG_LAB_DEVTOOLS || process.argv.includes('--devtools')) {
    win.webContents.openDevTools({ mode: 'detach' });
  }

  void win.loadFile(INDEX_HTML);
}

/** Main → page notices (the coloured bar at the top). */
function sendNotice(kind, text) {
  if (win && !win.isDestroyed() && !win.webContents.isDestroyed()) win.webContents.send('notice', { kind, text });
}

// ---------- IPC ----------
/** Phase 1 rule: only our own page may call us. */
function assertTrusted(event) {
  if (event.senderFrame?.url !== INDEX_URL) throw new Error(`Untrusted IPC sender: ${event.senderFrame?.url}`);
}

/** ipcMain.handle with the sender check and a log line for every failure. */
function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    assertTrusted(event);
    try {
      return await fn(event, ...args);
    } catch (err) {
      // The renderer gets the error too (as a rejected promise), but its
      // message is shortened. The log keeps the full stack.
      mainLog.error(`IPC ${channel} failed`, err);
      throw err;
    }
  });
}

function registerIpc() {
  // ---- Lesson 01: main-process bugs ----
  handle('stats:summarize', (_event, text) => {
    if (typeof text !== 'string') throw new Error('text must be a string');
    const result = summarize(text); // ← put a breakpoint here (lesson 01)
    mainLog.debug('summarize', result);
    return result;
  });

  handle('folder:measure', async () => {
    const dir = __dirname; // always the bug-lab folder: no path from the page
    const result = await folderSize(dir); // ← and here
    mainLog.info(`measured ${dir}: ${result.files} files, ${result.bytes} bytes`);
    return { dir, ...result };
  });

  // ---- Lesson 02: the renderer reads this, and gets it wrong ----
  handle('app:info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    versions: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
    pid: process.pid,
    // Lesson 01: non-empty only when started with --inspect / --inspect-brk
    inspectorUrl: inspector.url() ?? null,
    userData: app.getPath('userData'),
    logFile: log.transports.file.getFile().path,
    crashDumps: app.getPath('crashDumps'),
  }));

  // ---- Lesson 02: the renderer starts the clock and listens to ticks ----
  let clock = null;
  let tick = 0;
  ipcMain.on('clock:start', (event) => {
    if (event.senderFrame?.url !== INDEX_URL) return;
    clearInterval(clock);
    clock = setInterval(() => {
      tick += 1;
      if (!event.sender.isDestroyed()) event.sender.send('clock:tick', tick);
    }, 500);
  });
  ipcMain.on('clock:stop', () => clearInterval(clock));

  // ---- Lesson 04: a native dialog that the E2E test replaces ----
  handle('report:export', async (event, text) => {
    if (typeof text !== 'string') throw new Error('text must be a string');
    const owner = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(owner, {
      title: 'Export report',
      defaultPath: path.join(app.getPath('documents'), 'bug-lab-report.json'),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (canceled || !filePath) return null;
    const report = { createdAt: new Date().toISOString(), stats: summarize(text), text };
    await fs.promises.writeFile(filePath, JSON.stringify(report, null, 2), 'utf-8');
    mainLog.info(`report exported to ${filePath}`);
    return filePath;
  });

  // ---- Lesson 05: show the end of the log file in the page ----
  handle('log:read', async () => {
    const file = log.transports.file.getFile().path;
    const text = fs.existsSync(file) ? await fs.promises.readFile(file, 'utf-8') : '';
    return { file, lines: text.trimEnd().split(/\r?\n/).slice(-20) };
  });

  // ---- Lesson 06: crash dumps on disk ----
  handle('crash:list', () => listDumps(app.getPath('crashDumps')));

  // ---- Lessons 05 + 06: make trouble on purpose ----
  ipcMain.on('trouble', (event, what) => {
    if (event.senderFrame?.url !== INDEX_URL) return;
    mainLog.warn(`trouble requested: ${what}`);
    if (what === 'main-throw') {
      // Thrown from a timer, so no try/catch anywhere around it: an UNCAUGHT exception.
      setTimeout(() => {
        throw new Error('Bug Lab: uncaught exception in main');
      });
    }
    if (what === 'main-reject') {
      // A promise that rejects and that nobody awaits: an UNHANDLED rejection.
      void Promise.reject(new Error('Bug Lab: unhandled promise rejection in main'));
    }
    if (what === 'main-crash') {
      // A real native crash of the MAIN process: the whole app disappears.
      // No JavaScript handler runs, only the crash reporter writes a dump.
      setTimeout(() => process.crash(), 200);
    }
  });
}

/** Every *.dmp under the crashDumps folder (Crashpad keeps them in reports/). */
function listDumps(root) {
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.dmp'))
    .map((e) => {
      const full = path.join(e.parentPath, e.name);
      const stat = fs.statSync(full);
      return { file: full, size: stat.size, time: stat.mtime.toISOString() };
    })
    .sort((a, b) => b.time.localeCompare(a.time));
}

// ---------- Small file helpers ----------
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null; // missing or corrupt: just use the defaults
  }
}
function writeJson(file, value) {
  try {
    fs.writeFileSync(file, JSON.stringify(value));
  } catch (err) {
    mainLog.warn('could not save window state', err);
  }
}

// ---------- App lifecycle ----------
app.whenReady().then(() => {
  mainLog.info(`starting ${app.getName()} ${app.getVersion()} (Electron ${process.versions.electron}, pid ${process.pid})`);
  if (inspector.url()) mainLog.info(`debugger can attach at ${inspector.url()}`);
  registerIpc();
  createWindow();
});

app.on('window-all-closed', () => app.quit());

app.on('will-quit', () => mainLog.info('quitting'));

// 🧪 TRY IT
// 1. Run `npm run debug:brk`. The app doesn't open: main is paused before
//    line 1. Attach (lesson 01) and step over the first few lines. When does
//    the window appear?
// 2. Comment out log.errorHandler.startCatching(...) and click "Throw in
//    main". What does Electron do by default with an uncaught exception?
// 3. Move crashReporter.start() into app.whenReady(). Is a crash during
//    startup still recorded? (Answer in lesson 06.)
