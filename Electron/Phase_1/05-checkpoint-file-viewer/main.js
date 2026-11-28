// =============================================================
// ✅ PHASE 1 CHECKPOINT: Native File Viewer / Editor
// "A plain HTML Electron app with a button that opens a native file
//  dialog and shows the file's contents."
// Run: npm run checkpoint
//
// Everything from Phase 1 together:
//   lifecycle (01) · preload + isolation (02) · invoke/send/push IPC (03) · security (04)
//
// Security design: the RENDERER never sends a file path to read.
// The MAIN process asks the user with a native dialog, so only files the
// user picked can be read. Saving works the same way.
// =============================================================
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fsp = require('fs/promises');

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB: keep the demo simple and fast
let mainWindow;
let currentFilePath = null; // remembered in MAIN, not trusted from the renderer

const TEXT_FILTERS = [
  { name: 'Text & code', extensions: ['txt', 'md', 'json', 'js', 'ts', 'html', 'css', 'scss', 'csv', 'log', 'xml', 'yml', 'yaml'] },
  { name: 'All files', extensions: ['*'] },
];

async function readTextFile(filePath) {
  const stats = await fsp.stat(filePath);
  if (stats.size > MAX_FILE_BYTES) {
    throw new Error(`File is ${(stats.size / 1024 / 1024).toFixed(1)} MB, the limit is 2 MB`);
  }
  const buffer = await fsp.readFile(filePath);
  if (buffer.includes(0)) {
    // A zero byte almost always means a binary file (image, exe, zip...)
    throw new Error('This looks like a binary file, only text files are supported');
  }
  return {
    name: path.basename(filePath),
    path: filePath,
    size: stats.size,
    modified: stats.mtime.toISOString(),
    content: buffer.toString('utf-8'),
  };
}

// ---------- IPC: open ----------
ipcMain.handle('file:open', async () => {
  // The dialog is MODAL to our window (pass mainWindow as the parent)
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Open a text file',
    defaultPath: app.getPath('documents'),
    properties: ['openFile'],
    filters: TEXT_FILTERS,
  });
  if (canceled || filePaths.length === 0) return null; // user pressed Cancel

  const file = await readTextFile(filePaths[0]);
  currentFilePath = file.path;
  mainWindow.setTitle(`${file.name} - File Viewer`);
  console.log(`[main] opened ${file.path} (${file.size} bytes)`);
  return file;
});

// ---------- IPC: save (to the file that was opened) ----------
ipcMain.handle('file:save', async (_event, content) => {
  if (typeof content !== 'string') throw new Error('Content must be text');
  if (!currentFilePath) return saveAs(content);
  await fsp.writeFile(currentFilePath, content, 'utf-8');
  console.log(`[main] saved ${currentFilePath}`);
  return { path: currentFilePath, name: path.basename(currentFilePath) };
});

// ---------- IPC: save as (user picks the location) ----------
ipcMain.handle('file:save-as', async (_event, content) => {
  if (typeof content !== 'string') throw new Error('Content must be text');
  return saveAs(content);
});

async function saveAs(content) {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Save file as',
    defaultPath: currentFilePath || path.join(app.getPath('documents'), 'untitled.txt'),
    filters: TEXT_FILTERS,
  });
  if (canceled || !filePath) return null;
  await fsp.writeFile(filePath, content, 'utf-8');
  currentFilePath = filePath;
  mainWindow.setTitle(`${path.basename(filePath)} - File Viewer`);
  console.log(`[main] saved as ${filePath}`);
  return { path: filePath, name: path.basename(filePath) };
}

// ---------- IPC: native message box (one more dialog type) ----------
ipcMain.handle('dialog:confirm-discard', async () => {
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: 'warning',
    buttons: ['Discard changes', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    title: 'Unsaved changes',
    message: 'You have unsaved changes.',
    detail: 'Opening another file will discard them.',
  });
  return response === 0;
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 600,
    minHeight: 400,
    title: 'File Viewer',
    backgroundColor: '#1e1e2e',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());

  // Security: no navigation, no popups (exercise 04, Rule 5)
  mainWindow.webContents.on('will-navigate', (e) => e.preventDefault());
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 EXTRA CHALLENGES
// 1. Allow opening MULTIPLE files (properties: ['openFile', 'multiSelections'])
//    and show them as tabs.
// 2. Push 'file:changed-on-disk' to the renderer using fs.watch() when the
//    open file is modified by another program (Pattern 3!).
// 3. Ask "save changes?" when the user closes the window with unsaved edits
//    (hint: mainWindow.on('close', e => ...) plus a dialog).
// 4. Support drag-and-drop of a file onto the window (hint: in the preload,
//    webUtils.getPathForFile(file) gives the path of a dropped File).
