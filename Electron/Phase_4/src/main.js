// =============================================================
// PACKAGING LAB: main process
//
// One small app that you package in different ways (lessons 01–07).
// It reports facts ABOUT ITSELF, so you can see what changes between
//   npm start         (dev: plain files in this folder, Electron from node_modules)
//   win-unpacked\     (packaged, not installed)
//   the installed app (NSIS installer → %LOCALAPPDATA%\Programs\...)
//
// Read in this order: paths() → lab:info → lab:asar-tests → lab:sqlite → updater
// =============================================================
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { execFile } = require('node:child_process');

// The appId from electron-builder.yml. Windows uses it (the
// "AppUserModelID") to group taskbar buttons and to show notifications.
// The installer sets it on the Start-menu shortcut; we set it here too so
// dev mode behaves the same.
const APP_ID = 'com.learnelectron.packaginglab';
app.setAppUserModelId(APP_ID);

let mainWindow;

// ---------- 1. Where are my files? ----------
// The single most important packaging function. Code that hard-codes
// paths like path.join(__dirname, '../extra') works in dev and BREAKS
// once packaged, because the folder layout changes:
//
//                    dev (npm start)              packaged
//   app.getAppPath() C:\...\Phase_4               ...\resources\app.asar
//   __dirname        C:\...\Phase_4\src           ...\resources\app.asar\src
//   extraResources   (not copied: use extra\)     ...\resources\extra
function paths() {
  return {
    // extraResources are copied NEXT TO app.asar, not into it.
    // In dev there's no resources folder, so read the source folder instead.
    extra: app.isPackaged
      ? path.join(process.resourcesPath, 'extra')
      : path.join(app.getAppPath(), 'extra'),
    // A file packed INSIDE app.asar
    inside: path.join(__dirname, 'data', 'inside.txt'),
    // A file listed in asarUnpack: it is ALSO outside the archive, in
    // app.asar.unpacked\. Node code still uses the normal path (Electron
    // redirects it); other programs need the .unpacked path.
    unpacked: path.join(__dirname, 'data', 'unpacked', 'tool-config.txt'),
  };
}

/** The path an outside program (cmd, a .exe you spawn) must use. */
function realPathForOtherPrograms(p) {
  return p.replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
}

// ---------- 2. Facts about this running copy ----------
ipcMain.handle('lab:info', () => {
  const p = paths();
  return {
    isPackaged: app.isPackaged,
    name: app.getName(), // productName from package.json
    version: app.getVersion(), // version from package.json (or extraMetadata)
    appId: APP_ID,
    exePath: app.getPath('exe'), // dev: node_modules\electron\dist\electron.exe
    appPath: app.getAppPath(),
    dirname: __dirname,
    resourcesPath: process.resourcesPath,
    extraResources: p.extra,
    userData: app.getPath('userData'), // %APPDATA%\<productName>, same in dev and packaged
    insideAsar: __dirname.includes(`app.asar`),
    versions: {
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
    },
    // Command-line args: the auto-updater passes --updated after an update
    argv: process.argv.slice(1),
  };
});

// ---------- 3. ASAR: what works and what doesn't (lesson 02) ----------
/** Ask cmd.exe (a NON-Electron program) to print a file. */
function typeWithCmd(file) {
  return new Promise((resolve) => {
    execFile('cmd.exe', ['/d', '/c', 'type', file], { windowsHide: true }, (err, stdout, stderr) => {
      if (err) resolve({ ok: false, detail: (stderr || err.message).trim() });
      else resolve({ ok: true, detail: stdout.trim().split(/\r?\n/)[0] });
    });
  });
}

function attempt(fn) {
  try {
    return { ok: true, detail: String(fn()).trim().split(/\r?\n/)[0] };
  } catch (err) {
    return { ok: false, detail: `${err.code ?? ''} ${err.message}`.trim() };
  }
}

ipcMain.handle('lab:asar-tests', async () => {
  const p = paths();
  const tests = [];
  const add = (name, explain, result) => tests.push({ name, explain, ...result });

  add(
    'Node fs reads a file inside app.asar',
    "Electron patches fs, so app.asar looks like a normal folder to YOUR code.",
    attempt(() => fs.readFileSync(p.inside, 'utf8')),
  );
  add(
    'Node fs lists a folder inside app.asar',
    'readdir, stat, existsSync all work too.',
    attempt(() => fs.readdirSync(path.dirname(p.inside)).join(', ')),
  );
  add(
    'cmd.exe reads the same file',
    'Other programs see app.asar as ONE file, so the path inside it does not exist for them.',
    await typeWithCmd(p.inside),
  );
  add(
    'cmd.exe reads an asarUnpack file',
    'asarUnpack copies the file to app.asar.unpacked\\ where any program can read it.',
    await typeWithCmd(realPathForOtherPrograms(p.unpacked)),
  );
  add(
    'Node fs reads an extraResources file',
    'extraResources sit next to app.asar as normal files.',
    attempt(() => fs.readFileSync(path.join(p.extra, 'notes.txt'), 'utf8')),
  );
  add(
    'cmd.exe reads the extraResources file',
    'Normal files, so other programs can use them (configs, helper .exe files, drivers).',
    await typeWithCmd(path.join(p.extra, 'notes.txt')),
  );
  add(
    'Write a new file inside the app folder',
    'app.asar is READ-ONLY. Save user data in app.getPath("userData") instead.',
    attempt(() => {
      const target = path.join(__dirname, 'data', 'written-at-runtime.txt');
      fs.writeFileSync(target, `written ${new Date().toISOString()}`);
      return `wrote ${target}`;
    }),
  );
  add(
    'Write a file in userData',
    'Always works, in dev and packaged, per-user and per-machine installs.',
    attempt(() => {
      const target = path.join(app.getPath('userData'), 'written-at-runtime.txt');
      fs.writeFileSync(target, `written ${new Date().toISOString()}`);
      return `wrote ${target}`;
    }),
  );
  return tests;
});

// ---------- 4. A native module (lesson 03) ----------
ipcMain.handle('lab:sqlite', () => {
  try {
    // Required lazily, so a broken native module shows an error in the page
    // instead of crashing the whole app at startup.
    const Database = require('better-sqlite3');
    const db = new Database(path.join(app.getPath('userData'), 'lab.db'));
    db.exec('CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY, version TEXT, packaged INTEGER, at TEXT)');
    db.prepare('INSERT INTO runs (version, packaged, at) VALUES (?, ?, ?)').run(
      app.getVersion(),
      app.isPackaged ? 1 : 0,
      new Date().toISOString(),
    );
    const sqliteVersion = db.prepare('SELECT sqlite_version() AS v').get().v;
    const recent = db.prepare('SELECT version, packaged, at FROM runs ORDER BY id DESC LIMIT 5').all();
    const total = db.prepare('SELECT COUNT(*) AS n FROM runs').get().n;
    db.close();

    // Which compiled .node file did Node load? require.cache shows the path
    // INSIDE app.asar, but Windows can only load a DLL (a .node file IS a
    // DLL) from a real file. electron-builder unpacked it ("smartUnpack")
    // and Electron quietly redirected the load to app.asar.unpacked\.
    const nativeFiles = Object.keys(require.cache)
      .filter((k) => k.endsWith('.node'))
      .map((k) => {
        const onDisk = realPathForOtherPrograms(k);
        return { requiredAs: k, onDisk, onDiskExists: fs.existsSync(onDisk) };
      });
    return { ok: true, sqliteVersion, total, recent, nativeFiles };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

// ---------- 5. Open folders in Explorer (fixed list, never a path from the page) ----------
ipcMain.handle('lab:open-folder', (_e, key) => {
  const p = paths();
  const folders = {
    userData: app.getPath('userData'),
    resources: process.resourcesPath,
    exe: path.dirname(app.getPath('exe')),
    extra: p.extra,
  };
  if (!(key in folders)) throw new Error(`Unknown folder: ${key}`);
  return shell.openPath(folders[key]);
});

// ---------- 6. Auto-update (lesson 07) ----------
require('./updater').setup(ipcMain, () => mainWindow);

// ---------- Window ----------
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 820,
    title: `${app.getName()} ${app.getVersion()}${app.isPackaged ? '' : ' (dev)'}`,
    backgroundColor: '#1e1e2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // DevTools stay available in this lab so you can look around the
      // packaged app. A real app often uses: devTools: !app.isPackaged
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
}

// Only one copy at a time (the auto-updater and installer rely on it too)
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow?.isMinimized()) mainWindow.restore();
    mainWindow?.focus();
  });
  app.whenReady().then(() => {
    console.log(`[main] ${app.getName()} ${app.getVersion()} | packaged=${app.isPackaged}`);
    console.log(`[main] resources: ${process.resourcesPath}`);
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}

// 🧪 TRY IT (do these after lesson 02, with a packaged build):
// 1. Change paths().extra to always use path.join(app.getAppPath(), 'extra').
//    Run `npm start` (works) then `npm run pack` and the win-unpacked exe.
//    The extraResources tests now fail: the classic "works on my machine" bug.
// 2. Remove realPathForOtherPrograms() from the asarUnpack test, repack,
//    and see cmd.exe fail even though the file IS unpacked.
// 3. Set `asar: false` (npm run pack:no-asar) and run the tests again.
//    Which ones change? Why is "write inside the app folder" now allowed?
