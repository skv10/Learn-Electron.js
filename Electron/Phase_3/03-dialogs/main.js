// =============================================================
// EXERCISE 03: DIALOGS
// Run: npm run dialogs
//
// You learn:
//   1. showOpenDialog: files, multi-select, folders, filters
//   2. showSaveDialog: default name/folder, filters, overwrite prompt
//   3. showMessageBox: buttons, defaultId/cancelId, checkbox, types
//   4. showErrorBox: the one dialog you can show BEFORE app is ready
//   5. Modal (parent window) vs. not modal
//   6. Async vs *Sync: why the Sync versions freeze your main process
//   7. "Unsaved changes?" when the user closes the window
//
// Every handler returns the RAW result object, so you can see exactly what
// each dialog gives back.
// =============================================================
const { app, dialog, ipcMain, BrowserWindow } = require('electron');
const path = require('path');
const { createSecureWindow, assertTrusted } = require('../shared/window');

let mainWindow;
let rendererIsDirty = false;

/** The window that asked: dialogs attached to it are MODAL to it. */
const winOf = (event) => BrowserWindow.fromWebContents(event.sender);

// ---------- 1. Open ----------
ipcMain.handle('dialog:open', async (event, kind) => {
  assertTrusted(event);
  /** @type {Electron.OpenDialogOptions} */
  const options = {
    title: 'Pick something',
    defaultPath: app.getPath('documents'),
    buttonLabel: 'Choose', // replaces "Open"
  };
  if (kind === 'images') {
    options.properties = ['openFile', 'multiSelections'];
    options.filters = [
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }, // no dots!
      { name: 'All files', extensions: ['*'] },
    ];
  } else if (kind === 'folder') {
    options.properties = ['openDirectory', 'createDirectory'];
  } else {
    options.properties = ['openFile'];
  }
  // Pass the window first → the dialog is modal: the window can't be clicked.
  return dialog.showOpenDialog(winOf(event), options); // { canceled, filePaths }
});

// ---------- 2. Save ----------
ipcMain.handle('dialog:save', async (event) => {
  assertTrusted(event);
  return dialog.showSaveDialog(winOf(event), {
    title: 'Save report',
    defaultPath: path.join(app.getPath('documents'), `report-${new Date().toISOString().slice(0, 10)}.csv`),
    filters: [
      { name: 'CSV', extensions: ['csv'] },
      { name: 'Text', extensions: ['txt'] },
    ],
    // The dialog itself asks "replace existing file?" (on by default on Windows).
    // It NEVER writes anything: it only returns the chosen path. See exercise 05.
  }); // { canceled, filePath }
});

// ---------- 3. Message boxes ----------
ipcMain.handle('dialog:message', async (event, kind) => {
  assertTrusted(event);
  const presets = {
    info: { type: 'info', message: 'Your export is ready.', buttons: ['OK'] },
    question: {
      type: 'question',
      message: 'Send the report to the team?',
      detail: 'Everyone in "Finance" will get an email.',
      buttons: ['Send', 'Send later', 'Cancel'],
      defaultId: 0, // Enter
      cancelId: 2, // Esc / closing the box returns this index
    },
    warning: {
      type: 'warning',
      message: 'Delete 3 items?',
      detail: 'You can find them in the Recycle Bin.',
      buttons: ['Delete', 'Cancel'],
      defaultId: 1, // the SAFE choice is the default
      cancelId: 1,
      checkboxLabel: "Don't ask me again",
      checkboxChecked: false,
    },
    error: { type: 'error', message: 'Could not connect to the server.', detail: 'ECONNREFUSED 127.0.0.1:3000', buttons: ['Retry', 'Close'] },
  };
  const options = presets[kind];
  if (!options) throw new Error(`Unknown kind: ${kind}`);
  // On Windows, buttons named like "Cancel"/"Yes" become normal buttons,
  // others may become big "command links". noLink: true keeps them as buttons.
  const result = await dialog.showMessageBox(winOf(event), { title: 'Exercise 03', noLink: true, ...options });
  return { ...result, buttonClicked: options.buttons[result.response] }; // { response, checkboxChecked }
});

// ---------- 4. Error box ----------
ipcMain.handle('dialog:error-box', (event) => {
  assertTrusted(event);
  // Synchronous, no parent, no options. Its strength: it works even before
  // 'ready', e.g. in a startup crash handler (see 🧪 TRY IT 1).
  dialog.showErrorBox('Something broke', 'showErrorBox() is the simplest dialog: a title, a message, OK.');
  return 'closed';
});

// ---------- 5. Modal vs. not ----------
ipcMain.handle('dialog:not-modal', async (event) => {
  assertTrusted(event);
  // No window argument → a free-floating dialog. The app window stays
  // clickable behind it. Usually NOT what you want.
  const r = await dialog.showMessageBox({ type: 'info', message: 'I have no parent window.', detail: 'Try clicking the app window behind me.' });
  return r;
});

// ---------- 6. Sync dialogs block main ----------
// Main pushes a tick every 250 ms. Watch the counter on the page.
let ticks = 0;
setInterval(() => mainWindow?.webContents.send('main:tick', ++ticks), 250);

ipcMain.handle('dialog:async', async (event) => {
  assertTrusted(event);
  const r = await dialog.showMessageBox(winOf(event), { message: 'ASYNC dialog', detail: 'The tick counter keeps going: main is free while I am open.' });
  return r.response;
});

ipcMain.handle('dialog:sync', (event) => {
  assertTrusted(event);
  // showMessageBoxSync BLOCKS the main process's event loop until closed.
  // No timers, no IPC, no other windows, nothing. Use the async version.
  return dialog.showMessageBoxSync(winOf(event), { message: 'SYNC dialog', detail: 'The tick counter is FROZEN: main is blocked while I am open.' });
});

// ---------- 7. Unsaved changes on close ----------
ipcMain.on('doc:dirty', (event, dirty) => {
  try { assertTrusted(event); } catch { return; }
  rendererIsDirty = Boolean(dirty);
  mainWindow.setDocumentEdited(rendererIsDirty); // macOS: dot in the close button
});

function createWindow() {
  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 03: Dialogs', width: 980, height: 820 });

  mainWindow.on('close', (event) => {
    if (!rendererIsDirty) return; // nothing to lose → close normally
    // 'close' handlers must decide SYNCHRONOUSLY. So: always cancel, ask
    // asynchronously, then close again for real if the user agrees.
    event.preventDefault();
    dialog
      .showMessageBox(mainWindow, {
        type: 'warning',
        message: 'You have unsaved changes.',
        detail: 'Close anyway and lose them?',
        buttons: ['Discard and close', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      })
      .then(({ response }) => {
        if (response === 0) {
          rendererIsDirty = false; // so the next 'close' passes straight through
          mainWindow.close();
        }
      });
  });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. At the very top of this file add:
//      process.on('uncaughtException', (e) => { dialog.showErrorBox('Crash', e.stack); app.exit(1); });
//    and then `throw new Error('boom')` before app.whenReady(). Only
//    showErrorBox can appear that early. Try showMessageBox instead: what happens?
// 2. Give 'dialog:save' a `properties: ['showOverwriteConfirmation']` and pick
//    an existing file. Then remove it. (Windows always asks; Linux doesn't.)
// 3. In the close handler, make the dialog THREE buttons: Save / Don't save /
//    Cancel. "Save" should ask the page to save (webContents.send) and close
//    after the page answers. This is the real-world version.
// 4. Open the SYNC dialog and, while it's open, try to drag the main window
//    by its title bar. Then try with the ASYNC one.
