// =============================================================
// PERF LAB · main process
//
//   lesson 01  startup: what happens before the window shows, and how long
//   lesson 02  keep main responsive: the same heavy job in 6 places
//   lesson 03  memory: windows and listeners that are never cleaned up
//
//   npm start              the fast way to start (the default)
//   npm run start:slow     the slow way: heavy require + sync init + show early
//   npm run start:gc       with --js-flags=--expose-gc (the "Force GC" button works)
//
// Environment variables (tests and scripts/measure-startup.mjs use them):
//   PERF_LAB_USER_DATA=<dir>      separate userData folder
//   PERF_LAB_EXIT_AFTER_LOAD=1    print the startup marks as JSON and quit
// =============================================================
const T0 = performance.now(); // ms since the process started (performance.timeOrigin)

const { app, BrowserWindow, ipcMain, utilityProcess } = require('electron');
const path = require('node:path');
const { Worker } = require('node:worker_threads');
const { countPrimes, countPrimesChunked } = require('./jobs/primes');

// ---------- Lesson 01: startup marks ----------
const marks = [{ name: 'main.js starts running', at: T0 }];
const mark = (name) => marks.push({ name, at: performance.now() });
mark('electron + own modules required');

const SLOW = process.argv.includes('--slow-start');
if (process.env.PERF_LAB_USER_DATA) app.setPath('userData', process.env.PERF_LAB_USER_DATA);

// ❌ Slow pattern 1: require a big module at the top "because we'll need it".
// Every require at the top of main.js runs BEFORE the window can exist.
let heavy = null;
if (SLOW) {
  heavy = require('./heavy-module');
  mark(`heavy-module required at startup (${heavy.loadedInMs} ms)`);
}
/** ✅ Lazy: load it the first time it's needed (lesson 01). */
function getHeavy() {
  heavy ??= require('./heavy-module');
  return heavy;
}

/** ❌ Slow pattern 2: "initialise everything" synchronously before the window. */
function initEverythingSync() {
  const started = performance.now();
  countPrimes(1_500_000); // stands in for: open a DB, read settings, scan a folder, warm a cache
  return Math.round(performance.now() - started);
}

/** @type {BrowserWindow | null} */
let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1150,
    height: 900,
    title: 'Perf Lab',
    // ✅ Same colour as the page: no white flash while it loads.
    backgroundColor: '#1e1e2e',
    // ❌ Slow pattern 3: show: true shows an EMPTY window first; the user
    // watches it fill in. ✅ show: false + 'ready-to-show' shows it once painted.
    show: SLOW,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mark('BrowserWindow created');

  win.once('ready-to-show', () => {
    mark("'ready-to-show' (first paint done)");
    win?.show();
    exitIfMeasuring();
  });
  win.webContents.once('did-finish-load', () => {
    mark("'did-finish-load'");
    // ✅ Deferred work: things the FIRST screen doesn't need start AFTER it.
    setTimeout(() => {
      startBackgroundWork();
      mark('deferred work started (after load)');
      exitIfMeasuring();
    }, 0);
  });
  win.on('closed', () => (win = null));
  void win.loadFile(path.join(__dirname, 'index.html'));
}

/**
 * For scripts/measure-startup.mjs: print the marks and quit once BOTH
 * 'ready-to-show' and the deferred work have happened. They come in either
 * order: 'ready-to-show' is sometimes after 'did-finish-load'.
 */
function exitIfMeasuring() {
  if (!process.env.PERF_LAB_EXIT_AFTER_LOAD) return;
  const names = marks.map((m) => m.name);
  if (!names.some((n) => n.startsWith("'ready-to-show'")) || !names.some((n) => n.startsWith('deferred'))) return;
  process.stdout.write(`PERF_LAB_MARKS ${JSON.stringify(marks)}\n`);
  app.quit();
}

/** Anything that can wait: update checks, telemetry, cache warming, indexing… */
function startBackgroundWork() {
  startMetrics();
}

// ---------- Lesson 02: the same job in 6 places ----------
let jobRunning = false;

/** Send job progress to the page (it draws the progress bar). */
const progress = (sender, mode) => (done) => {
  if (!sender.isDestroyed()) sender.send('job:progress', { mode, done });
};

function registerJobIpc() {
  // A ping the page sends every 50 ms. If main is busy, the answer is late:
  // that delay is what users feel as "the app hangs" (lesson 02's graph).
  ipcMain.handle('ping', () => performance.now());

  ipcMain.handle('job:run', async (event, mode, limit) => {
    if (jobRunning) throw new Error('A job is already running');
    if (!Number.isInteger(limit) || limit < 1 || limit > 50_000_000) throw new Error('bad limit');
    jobRunning = true;
    const started = performance.now();
    const onProgress = progress(event.sender, mode);
    try {
      let count;
      if (mode === 'main-sync') {
        // ❌ Blocks main: no IPC, no timers, no window events until it's done.
        count = countPrimes(limit, onProgress);
      } else if (mode === 'main-chunked') {
        // 🟡 Cooperative: yields every ~8 ms. Responsive, but slower and still on main.
        count = await countPrimesChunked(limit, onProgress);
      } else if (mode === 'worker-thread') {
        count = await runInWorkerThread(limit, onProgress);
      } else if (mode === 'utility-process') {
        count = await runInUtilityProcess(limit, onProgress);
      } else {
        throw new Error(`unknown mode ${mode}`);
      }
      return { mode, count, ms: Math.round(performance.now() - started) };
    } finally {
      jobRunning = false;
    }
  });
}

/** ✅ worker_threads: a thread inside the main process. */
function runInWorkerThread(limit, onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'jobs', 'worker-thread.js'), { workerData: { limit } });
    worker.on('message', (msg) => {
      if (msg.type === 'progress') onProgress(msg.done);
      if (msg.type === 'result') resolve(msg.count);
    });
    worker.once('error', reject);
    worker.once('exit', (code) => code !== 0 && reject(new Error(`worker exited with code ${code}`)));
  });
}

/** ✅ utilityProcess: a separate OS process, managed by Electron. */
function runInUtilityProcess(limit, onProgress) {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(path.join(__dirname, 'jobs', 'utility-process.js'), [], {
      serviceName: 'Perf Lab prime counter', // shown as `name` in app.getAppMetrics()
    });
    child.on('message', (msg) => {
      if (msg.type === 'progress') onProgress(msg.done);
      if (msg.type === 'result') {
        resolve(msg.count);
        child.kill(); // one job per process here; a real app might keep it alive and reuse it
      }
    });
    child.once('exit', (code) => reject(new Error(`utility process exited early (code ${code})`)));
    child.postMessage({ type: 'start', limit });
  });
}

// ---------- Lesson 01: the lazily-loaded module ----------
ipcMain.handle('heavy:use', () => {
  const alreadyLoaded = heavy !== null;
  const started = performance.now();
  const mod = getHeavy();
  return { alreadyLoaded, tookMs: Math.round(performance.now() - started), text: mod.describe() };
});
ipcMain.handle('startup:marks', () => marks.map((m) => ({ ...m, at: Math.round(m.at) })));
ipcMain.on('startup:renderer-mark', (_e, name) => mark(name));

// ---------- Lesson 03: windows that leak, windows that don't ----------
const leak = {
  /** ❌ Every window ever opened, closed or not. Nothing removes them. */
  windows: [],
  /** ❌ Timers that keep sending to windows that may be gone. */
  timers: [],
  errors: 0,
  lastError: '',
};
let cleanTimers = 0; // live timers of clean windows (should go back to 0)
const warnings = [];

process.on('warning', (w) => warnings.push(`${w.name}: ${w.message}`));
// Count the "Object has been destroyed" errors that leaky timers cause.
process.on('uncaughtException', (err) => {
  leak.errors++;
  leak.lastError = err.message;
});

function childWindow() {
  return new BrowserWindow({
    width: 360,
    height: 200,
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload-child.js'), sandbox: true, contextIsolation: true },
  });
}

/** ❌ The leaky way: everything a window touches is kept forever. */
function openLeakyWindow() {
  const child = childWindow();
  leak.windows.push(child); // ❌ 1. a reference that outlives the window

  // ❌ 2. a NEW global listener per window, never removed. The window is
  //    captured by the closure, so it can't be garbage-collected either.
  ipcMain.on('child:hello', (event) => {
    if (event.sender === child.webContents) child.setTitle('hello');
  });

  // ❌ 3. a timer that is never cleared. After the window closes,
  //    child.webContents throws "Object has been destroyed" every second.
  leak.timers.push(setInterval(() => child.webContents.send('child:tick', Date.now()), 1000));

  return child;
}

/** ✅ The clean way: everything is undone in 'closed'. */
function openCleanWindow() {
  const child = childWindow();
  const timer = setInterval(() => {
    if (!child.isDestroyed()) child.webContents.send('child:tick', Date.now());
  }, 1000);
  cleanTimers++;
  child.once('closed', () => {
    clearInterval(timer); // ✅ stop the timer
    cleanTimers--;
    // ✅ nothing else to undo: no global array, and the ONE 'child:hello'
    //    listener below serves every window (it uses event.sender).
  });
  return child;
}
// ✅ One listener for all windows, registered once.
ipcMain.on('child:hello-clean', (event) => BrowserWindow.fromWebContents(event.sender)?.setTitle('hello'));

async function openAndClose(kind, count) {
  for (let i = 0; i < count; i++) {
    const child = kind === 'leaky' ? openLeakyWindow() : openCleanWindow();
    await child.loadFile(path.join(__dirname, 'child.html'), { query: { kind } });
    // close() only STARTS closing; 'closed' fires a moment later. Wait for it,
    // or the stats below still count the window (found by the first test run).
    const closed = new Promise((resolve) => child.once('closed', resolve));
    child.close();
    await closed;
  }
}

ipcMain.handle('windows:cycle', async (_e, kind, count) => {
  if (kind !== 'leaky' && kind !== 'clean') throw new Error('bad kind');
  await openAndClose(kind, Math.min(Math.max(count | 0, 1), 50));
  return windowStats();
});
ipcMain.handle('windows:stats', () => windowStats());
ipcMain.handle('memory:gc', () => {
  if (typeof global.gc !== 'function') return { ok: false, reason: 'start with `npm run start:gc` (--js-flags=--expose-gc)' };
  global.gc();
  return { ok: true };
});

function windowStats() {
  return {
    openWindows: BrowserWindow.getAllWindows().length,
    leakedReferences: leak.windows.length,
    leakedDestroyed: leak.windows.filter((w) => w.isDestroyed()).length,
    helloListeners: ipcMain.listenerCount('child:hello'),
    leakyTimers: leak.timers.length,
    cleanTimers,
    destroyedErrors: leak.errors,
    lastError: leak.lastError,
    warnings: warnings.slice(-3),
    mainHeapMB: +(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1),
  };
}

// ---------- Process metrics: who uses what (lessons 02 + 03) ----------
function startMetrics() {
  setInterval(() => {
    if (!win || win.isDestroyed()) return;
    const metrics = app.getAppMetrics().map((m) => ({
      type: m.type,
      // fork({ serviceName }) appears as `name`; `serviceName` is Chromium's internal one
      name: m.name ?? m.serviceName ?? '',
      pid: m.pid,
      cpu: +m.cpu.percentCPUUsage.toFixed(1),
      memoryMB: +(m.memory.workingSetSize / 1024).toFixed(1), // workingSetSize is in KB
    }));
    win.webContents.send('metrics', metrics);
  }, 1000);
}

// ---------- App lifecycle ----------
app.whenReady().then(() => {
  mark("app 'ready'");
  if (SLOW) mark(`initEverythingSync() took ${initEverythingSync()} ms`);
  registerJobIpc();
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// 🧪 TRY IT
// 1. `npm run measure-startup`. Then move `require('./jobs/primes')` below
//    app.whenReady() (inside the job handler). Does it change anything? Why
//    not much? (It's small. Measure before you optimise.)
// 2. Click "main-sync" and immediately try to drag or resize the window.
// 3. In openLeakyWindow, add `child.once('closed', …)` that undoes all three
//    leaks. Then run the "leaky" E2E test: what does it expect now?
