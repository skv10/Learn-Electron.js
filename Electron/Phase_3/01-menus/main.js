// =============================================================
// EXERCISE 01: MENUS (application menu + context menus)
// Run: npm run menus
//
// You learn:
//   1. Building the app menu from a template (roles, accelerators,
//      checkbox/radio items, submenus, ids)
//   2. Menu → renderer: menu clicks are PUSHED to the page (IPC pattern 3)
//   3. Renderer → menu: enabling/disabling items from app state
//   4. Rebuilding the menu when its STRUCTURE changes (Open Recent)
//   5. Two kinds of context menu:
//        a) the automatic one for text (cut/copy/paste/spelling)
//        b) a custom one the page asks for, which returns the choice
// =============================================================
const { app, Menu, ipcMain, dialog, shell, BrowserWindow } = require('electron');
const { createSecureWindow, assertTrusted } = require('../shared/window');

let mainWindow;

// Menu state lives in MAIN. The renderer reports changes, main rebuilds.
const state = {
  dirty: false,
  recent: ['notes.txt', 'todo.md'],
  sidebar: true,
  theme: 'dark',
};

/** Tell the page that a menu item was clicked (IPC pattern 3: push). */
function sendMenuAction(action, extra = {}) {
  console.log(`[main] menu → ${action}`, extra);
  mainWindow?.webContents.send('menu:action', { action, ...extra });
}

function buildMenu() {
  const isMac = process.platform === 'darwin';

  /** @type {Electron.MenuItemConstructorOptions[]} */
  const template = [
    // macOS puts the app name as the first menu. Windows/Linux don't.
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: '&File', // & = Alt+F opens this menu on Windows/Linux
      submenu: [
        { label: 'New', accelerator: 'CmdOrCtrl+N', click: () => sendMenuAction('new') },
        {
          label: 'Open Recent',
          // A submenu built FROM DATA. When state.recent changes we must call
          // buildMenu() again: a menu can't add/remove items after creation.
          submenu: state.recent.length
            ? [
                ...state.recent.map((name) => ({ label: name, click: () => sendMenuAction('open-recent', { name }) })),
                { type: 'separator' },
                { label: 'Clear Recent', click: () => { state.recent = []; buildMenu(); } },
              ]
            : [{ label: '(empty)', enabled: false }],
        },
        { type: 'separator' },
        {
          id: 'save', // an id lets us find this item later (see doc:set-dirty)
          label: 'Save',
          accelerator: 'CmdOrCtrl+S',
          enabled: state.dirty,
          click: () => sendMenuAction('save'),
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }, // roles get the right label + shortcut per OS
      ],
    },
    {
      label: '&Edit',
      // ROLES: Electron/OS implement these. Without an Edit menu, Ctrl+C / Ctrl+V
      // stop working in text fields on macOS. Always keep one.
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: '&View',
      submenu: [
        {
          label: 'Show Sidebar',
          type: 'checkbox', // Electron flips `checked` for you before click() runs
          checked: state.sidebar,
          accelerator: 'CmdOrCtrl+B',
          click: (item) => { state.sidebar = item.checked; sendMenuAction('sidebar', { visible: item.checked }); },
        },
        {
          label: 'Theme',
          submenu: ['dark', 'light'].map((theme) => ({
            label: theme[0].toUpperCase() + theme.slice(1),
            type: 'radio', // radio items next to each other form one group
            checked: state.theme === theme,
            click: () => { state.theme = theme; sendMenuAction('theme', { theme }); },
          })),
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        {
          label: 'About this exercise',
          click: () =>
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About',
              message: 'Phase 3 · Exercise 01: Menus',
              detail: `Electron ${process.versions.electron}\nChrome ${process.versions.chrome}\nNode ${process.versions.node}`,
            }),
        },
        { label: 'Menu docs (opens your browser)', click: () => shell.openExternal('https://www.electronjs.org/docs/latest/api/menu') },
      ],
    },
  ];

  // ONE app menu for the whole app. (Windows/Linux can also give a single
  // window its own menu with win.setMenu(menu). See 🧪 TRY IT.)
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------- Renderer → main: keep the menu in sync with the page ----------
ipcMain.on('doc:set-dirty', (event, dirty) => {
  try { assertTrusted(event); } catch { return; }
  state.dirty = Boolean(dirty);
  // enabled / checked / visible can be changed IN PLACE on an existing item.
  // (A label can't be changed reliably on every OS: rebuild for that.)
  const item = Menu.getApplicationMenu()?.getMenuItemById('save');
  if (item) item.enabled = state.dirty;
});

ipcMain.on('recent:add', (event, name) => {
  try { assertTrusted(event); } catch { return; }
  if (typeof name !== 'string' || !name.trim() || name.length > 60) return;
  state.recent = [name.trim(), ...state.recent.filter((n) => n !== name.trim())].slice(0, 5);
  buildMenu(); // structure changed → rebuild
});

// ---------- Context menu (b): the page asks, main answers with the choice ----------
// The page can't create native menus itself (no Node in the renderer), so it
// asks main, and main resolves the Promise with what the user picked.
ipcMain.handle('context:item', (event, item) => {
  assertTrusted(event);
  if (!item || typeof item.name !== 'string') throw new Error('Bad item');

  return new Promise((resolve) => {
    let chosen = null;
    const menu = Menu.buildFromTemplate([
      { label: `"${item.name.slice(0, 30)}"`, enabled: false },
      { type: 'separator' },
      { label: 'Rename…', click: () => (chosen = 'rename') },
      { label: 'Duplicate', click: () => (chosen = 'duplicate') },
      { label: item.starred ? 'Unstar' : 'Star', click: () => (chosen = 'star') },
      { type: 'separator' },
      { label: 'Delete', click: () => (chosen = 'delete') },
    ]);
    menu.popup({
      window: BrowserWindow.fromWebContents(event.sender),
      // `callback` runs when the menu closes. click() handlers run BEFORE
      // it, so `chosen` is already set (or still null = dismissed).
      callback: () => resolve(chosen),
    });
  });
});

// ---------- Context menu (a): automatic, for text ----------
function attachTextContextMenu(win) {
  // Fires on every right-click in the page. `params` says what was clicked:
  // isEditable, selectionText, misspelledWord, dictionarySuggestions, x, y...
  win.webContents.on('context-menu', (_event, params) => {
    // Let the page handle its own right-clicks (the list items).
    // Here we only handle text: editable fields or selected text.
    if (!params.isEditable && !params.selectionText) return;

    const template = [];
    // Spelling suggestions (Chromium's spell checker, on by default on Windows)
    for (const word of params.dictionarySuggestions.slice(0, 4)) {
      template.push({ label: word, click: () => win.webContents.replaceMisspelling(word) });
    }
    if (params.misspelledWord) {
      template.push(
        { label: 'Add to dictionary', click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord) },
        { type: 'separator' },
      );
    }
    template.push(
      { role: 'cut', enabled: params.editFlags.canCut },
      { role: 'copy', enabled: params.editFlags.canCopy },
      { role: 'paste', enabled: params.editFlags.canPaste },
      { type: 'separator' },
      { role: 'selectAll' },
      { type: 'separator' },
      { label: 'Inspect Element', click: () => win.webContents.inspectElement(params.x, params.y) },
    );
    Menu.buildFromTemplate(template).popup({ window: win });
  });
}

app.whenReady().then(() => {
  buildMenu();
  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 01: Menus' });
  attachTextContextMenu(mainWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Remove the whole Edit menu from the template. Can you still copy/paste
//    in the textarea with Ctrl+C / Ctrl+V on Windows? (On macOS you can't.)
// 2. Add accelerator 'CmdOrCtrl+Shift+S' to a new "Save As…" item. Then press
//    it while the DevTools window is focused. Menu accelerators only work when
//    one of YOUR windows is focused (compare globalShortcut in exercise 07).
// 3. Call Menu.setApplicationMenu(null). What happens to Ctrl+R and
//    Ctrl+Shift+I? (They are roles in the default menu, not built into Chromium.)
// 4. Give a second window its own menu: win.setMenu(Menu.buildFromTemplate([...]))
//    and try `autoHideMenuBar: true` (press Alt to show it).
// 5. In buildMenu(), change the Save label to `Save${state.dirty ? ' *' : ''}`
//    and update it from doc:set-dirty with item.label = ... Does it change?
//    Then fix it by calling buildMenu() instead.
