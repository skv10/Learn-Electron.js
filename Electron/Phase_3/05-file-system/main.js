// =============================================================
// EXERCISE 05: FILE SYSTEM + app.getPath()
// Run: npm run files
//
// You learn:
//   1. app.getPath(): where an app SHOULD put its files (userData, temp,
//      documents…) and why never next to the .exe
//   2. A small notes app stored in userData/notes:
//        - names checked so ../../ tricks can't escape the folder
//        - ATOMIC writes (temp file + rename), so a crash can't leave a
//          half-written file
//        - delete = move to the Recycle Bin (shell.trashItem)
//   3. fs.watch: noticing changes made OUTSIDE the app
//   4. Drag a file IN (webUtils.getPathForFile) and drag a note OUT
//      (webContents.startDrag) to Explorer or the desktop
// =============================================================
const { app, ipcMain, shell } = require('electron');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const { createSecureWindow, assertTrusted } = require('../shared/window');
const { circleIcon } = require('../shared/icon');

let mainWindow;
const NOTES_DIR = path.join(app.getPath('userData'), 'notes');
const MAX_BYTES = 1024 * 1024;

// ---------- 1. Paths ----------
ipcMain.handle('paths:get', (event) => {
  assertTrusted(event);
  const names = ['home', 'appData', 'userData', 'sessionData', 'temp', 'desktop', 'documents', 'downloads', 'pictures', 'logs', 'crashDumps', 'exe'];
  const paths = Object.fromEntries(names.map((n) => [`app.getPath('${n}')`, safeGetPath(n)]));
  return {
    ...paths,
    'app.getAppPath()': app.getAppPath(),
    __dirname: __dirname,
    'process.resourcesPath': process.resourcesPath,
    'app.isPackaged': String(app.isPackaged),
  };
});

function safeGetPath(name) {
  try {
    return app.getPath(name);
  } catch (err) {
    return `(error: ${err.message})`;
  }
}

// ---------- 2. Notes ----------
/**
 * Turn a name from the renderer into a path INSIDE NOTES_DIR, or throw.
 * Never trust a path from the page: this is Phase 1 rule 3, applied.
 */
function notePath(name) {
  if (typeof name !== 'string') throw new Error('Name must be text');
  const clean = name.trim();
  if (!/^[\w\- .()]{1,60}\.(txt|md)$/i.test(clean)) {
    throw new Error('Use letters, numbers, - _ . ( ) and end with .txt or .md (max 60 chars)');
  }
  const full = path.resolve(NOTES_DIR, clean);
  // Belt and braces: even if the regex had a hole, refuse anything outside.
  if (path.dirname(full) !== NOTES_DIR) throw new Error('Not allowed outside the notes folder');
  return full;
}

/**
 * ATOMIC WRITE. writeFile() truncates the file first, then writes. If the
 * app crashes or the power goes out halfway, the note is empty or cut off.
 * Writing to a temp file and RENAMING it over the old one is (on the same
 * disk) all-or-nothing: you get the old file or the new one, never half.
 */
async function writeAtomic(file, content) {
  const tmp = `${file}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, content, 'utf-8');
  await fsp.rename(tmp, file);
}

async function listNotes() {
  const entries = await fsp.readdir(NOTES_DIR, { withFileTypes: true });
  const notes = [];
  for (const e of entries) {
    if (!e.isFile() || !/\.(txt|md)$/i.test(e.name)) continue; // skip .tmp files and folders
    const st = await fsp.stat(path.join(NOTES_DIR, e.name));
    notes.push({ name: e.name, size: st.size, modified: st.mtime.toISOString() });
  }
  return notes.sort((a, b) => b.modified.localeCompare(a.modified));
}

ipcMain.handle('notes:list', (event) => {
  assertTrusted(event);
  return listNotes();
});

ipcMain.handle('notes:read', async (event, name) => {
  assertTrusted(event);
  return fsp.readFile(notePath(name), 'utf-8');
});

ipcMain.handle('notes:write', async (event, name, content) => {
  assertTrusted(event);
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_BYTES) throw new Error('Content must be text, max 1 MB');
  await writeAtomic(notePath(name), content);
  return `saved ${name}`;
});

ipcMain.handle('notes:delete', async (event, name) => {
  assertTrusted(event);
  // Recycle Bin, not fs.unlink: users expect to be able to undo.
  await shell.trashItem(notePath(name));
  return `${name} moved to the Recycle Bin`;
});

ipcMain.handle('notes:open-folder', async (event) => {
  assertTrusted(event);
  const err = await shell.openPath(NOTES_DIR); // returns '' on success, an error string otherwise
  if (err) throw new Error(err);
  return NOTES_DIR;
});

ipcMain.handle('notes:reveal', (event, name) => {
  assertTrusted(event);
  shell.showItemInFolder(notePath(name)); // opens Explorer with the file selected
});

// ---------- 3. Watching the folder ----------
function watchNotes() {
  let timer;
  // fs.watch fires several events per change (and the exact events differ
  // per OS), so debounce and just say "something changed, reload".
  const watcher = fs.watch(NOTES_DIR, (eventType, filename) => {
    if (filename?.endsWith('.tmp')) return; // our own atomic-write temp files
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.log(`[main] notes folder changed (${eventType} ${filename})`);
      mainWindow?.webContents.send('notes:changed', { eventType, filename });
    }, 150);
  });
  app.on('will-quit', () => watcher.close());
}

// ---------- 4a. Drag a file IN ----------
// The page can't see real paths of dropped files (web security). The
// preload asks webUtils.getPathForFile() and sends us the path.
// We accept a path from the renderer HERE only because the user just
// dropped that file, and we still check it carefully.
ipcMain.handle('file:import', async (event, sourcePath) => {
  assertTrusted(event);
  if (typeof sourcePath !== 'string' || !path.isAbsolute(sourcePath)) throw new Error('Expected an absolute path');
  const st = await fsp.stat(sourcePath);
  if (!st.isFile()) throw new Error('Only files can be imported, not folders');
  if (st.size > MAX_BYTES) throw new Error(`File is ${st.size} bytes; the limit is 1 MB`);
  const buf = await fsp.readFile(sourcePath);
  if (buf.includes(0)) throw new Error('Looks like a binary file; only text is supported');

  // Pick a free name: report.txt, report (2).txt, report (3).txt…
  const parsed = path.parse(sourcePath);
  const base = parsed.name.replace(/[^\w\- .()]/g, '_').slice(0, 40) || 'imported';
  const ext = /^\.(txt|md)$/i.test(parsed.ext) ? parsed.ext : '.txt';
  let name = `${base}${ext}`;
  for (let i = 2; fs.existsSync(path.join(NOTES_DIR, name)); i++) name = `${base} (${i})${ext}`;

  await writeAtomic(notePath(name), buf.toString('utf-8'));
  return name;
});

// ---------- 4b. Drag a note OUT ----------
ipcMain.on('file:drag-out', (event, name) => {
  try {
    assertTrusted(event);
    // startDrag must be called while the mouse drag is happening, so the
    // page sends this from its 'dragstart' event. The icon is required.
    event.sender.startDrag({ file: notePath(name), icon: circleIcon('blue', 32) });
  } catch (err) {
    console.error(`[main] drag-out refused: ${err.message}`);
  }
});

app.whenReady().then(async () => {
  await fsp.mkdir(NOTES_DIR, { recursive: true });
  if ((await listNotes()).length === 0) {
    await writeAtomic(path.join(NOTES_DIR, 'welcome.md'), '# Welcome\n\nThis note lives in your userData folder.\nEdit me, or drop a .txt file onto the window.\n');
  }
  watchNotes();
  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 05: File system', width: 1100, height: 820 });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Click "Open notes folder", edit a note in Notepad and save it. The list
//    updates by itself (fs.watch). Create a new .txt there too.
// 2. In the page, click "Try ../ attack". Then delete the `path.dirname(full)`
//    check AND the regex in notePath() and try again. What could a hacked
//    renderer now read or overwrite?
// 3. Replace writeAtomic with a plain fsp.writeFile and add
//    `if (content.includes('crash')) process.exit(1)` between writing half
//    the content and the rest. Compare what's left on disk in both versions.
// 4. Compare app.getAppPath() and __dirname now with what you'll see in a
//    PACKAGED app (Phase 4): the code is then inside resources\app.asar,
//    which is READ-ONLY. That's why user files must go in userData.
// 5. Large files: read a 200 MB file with fs.createReadStream and send
//    progress pushes to the page instead of one giant readFile().
