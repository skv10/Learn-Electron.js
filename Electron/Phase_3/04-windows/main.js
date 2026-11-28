// =============================================================
// EXERCISE 04: WINDOW MANAGEMENT
// Run: npm run windows
//
// You learn:
//   1. Opening several windows, and tracking them in MAIN
//   2. Child and MODAL windows (parent / modal options)
//   3. Window → window messages: they always go THROUGH main
//   4. Frameless windows: your own title bar (-webkit-app-region: drag)
//      and your own min/max/close buttons
//   5. titleBarStyle 'hidden' + titleBarOverlay: custom bar, native buttons
//   6. Saving and restoring the main window's size/position/maximized
//      state, including the "monitor was unplugged" case
// =============================================================
const { app, ipcMain, BrowserWindow, screen } = require('electron');
const fs = require('fs');
const path = require('path');
const { createSecureWindow, assertTrusted } = require('../shared/window');

let mainWindow;
/** Every window we opened: id → { kind }. Main is the source of truth. */
const registry = new Map();

// =============================================================
// 6. WINDOW STATE (size, position, maximized), saved in userData
// =============================================================
const STATE_FILE = path.join(app.getPath('userData'), 'phase3-window-state.json');
const DEFAULT_BOUNDS = { width: 1000, height: 760 };

function loadWindowState() {
  try {
    const saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8'));
    // The trap: the window was on a second monitor that's now unplugged.
    // Restoring those x/y puts the window OFF SCREEN, and the user can't
    // find it. Only reuse the position if it's visible on a current display.
    const visible = screen.getAllDisplays().some((d) => {
      const a = d.workArea;
      return saved.x < a.x + a.width - 100 && saved.x + saved.width > a.x + 100 && saved.y >= a.y - 10 && saved.y < a.y + a.height - 50;
    });
    if (!visible) {
      console.log('[main] saved position is off-screen; using the default position');
      return { width: saved.width, height: saved.height, isMaximized: saved.isMaximized };
    }
    return saved;
  } catch {
    return { ...DEFAULT_BOUNDS }; // first run, or the file is corrupt
  }
}

function trackWindowState(win, restored) {
  // The second trap: with display scaling at 125% / 150% (common on
  // laptops), Windows converts sizes between "DIPs" and real pixels and
  // rounds each time. Ask for 900×700 and you may get 907×704; even MOVING
  // the window can change its size by a pixel or two. Save every value
  // as-is and the window slowly grows (or shrinks) with each restart.
  // Fix: a change of only a few pixels is rounding noise, not the user
  // resizing, so keep the size we already have.
  const NOISE_PX = 16; // observed here: up to 9 px at 125% scaling
  let kept = { width: restored.width, height: restored.height };

  let timer;
  const save = () => {
    if (win.isDestroyed() || win.isMinimized()) return;
    // getNormalBounds() = the size it will go back to when UN-maximized.
    // Saving getBounds() while maximized would save the full-screen size.
    const b = win.getNormalBounds();
    if (Math.abs(b.width - kept.width) > NOISE_PX || Math.abs(b.height - kept.height) > NOISE_PX) {
      kept = { width: b.width, height: b.height }; // a real resize
    }
    const state = { x: b.x, y: b.y, ...kept, isMaximized: win.isMaximized() };
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
    win.webContents.send('state:saved', state);
  };
  // move/resize fire MANY times per second while dragging: debounce.
  const saveSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  win.on('resize', saveSoon);
  win.on('move', saveSoon);
  win.on('maximize', save);
  win.on('unmaximize', save);
  win.on('close', save); // and once more, synchronously, on the way out
}

// =============================================================
// 1-5. OPENING WINDOWS
// =============================================================
function broadcastWindowList() {
  const list = [...registry].map(([id, info]) => ({ id, kind: info.kind }));
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('windows:list', list);
  }
}

function register(win, kind) {
  const id = win.id; // read it NOW: after 'closed', win.id throws
  registry.set(id, { kind });
  win.on('closed', () => {
    registry.delete(id);
    broadcastWindowList();
  });
  // Frameless windows need to know when to swap the □ / ❐ icon.
  win.on('maximize', () => win.webContents.send('win:maximized', true));
  win.on('unmaximize', () => win.webContents.send('win:maximized', false));
  win.webContents.once('did-finish-load', broadcastWindowList);
  return win;
}

function openWindow(kind, opener) {
  const common = { file: 'child.html', query: { kind }, width: 520, height: 420, minWidth: 380, minHeight: 300 };
  // Cascade new windows so they don't sit exactly on top of each other.
  const [x, y] = opener.getPosition();
  const offset = 30 * (registry.size % 8);
  switch (kind) {
    case 'normal':
      return register(createSecureWindow(__dirname, { ...common, x: x + 60 + offset, y: y + 60 + offset, title: 'Normal window' }), kind);
    case 'child':
      // A CHILD stays on top of its parent and closes with it, but the
      // parent stays usable.
      return register(createSecureWindow(__dirname, { ...common, parent: opener, title: 'Child window' }), kind);
    case 'modal':
      // A MODAL child disables its parent until it closes (like a dialog).
      return register(
        createSecureWindow(__dirname, { ...common, parent: opener, modal: true, width: 440, height: 340, resizable: false, minimizable: false, title: 'Modal window' }),
        kind,
      );
    case 'frameless':
      // No OS title bar or buttons at all. The page must provide a drag area
      // and buttons (see child.css: -webkit-app-region).
      return register(createSecureWindow(__dirname, { ...common, x: x + 120 + offset, y: y + 80 + offset, frame: false }), kind);
    case 'overlay':
      // Hidden title bar, but Windows/Linux still draw native min/max/close
      // on top of YOUR page, in your colours. Best of both.
      return register(
        createSecureWindow(__dirname, {
          ...common,
          x: x + 160 + offset,
          y: y + 100 + offset,
          titleBarStyle: 'hidden',
          titleBarOverlay: { color: '#282a3a', symbolColor: '#e4e4ef', height: 36 },
        }),
        kind,
      );
    default:
      throw new Error(`Unknown window kind: ${kind}`);
  }
}

// =============================================================
// IPC
// =============================================================
const senderWindow = (event) => BrowserWindow.fromWebContents(event.sender);

ipcMain.handle('win:open', (event, kind) => {
  assertTrusted(event);
  return openWindow(kind, senderWindow(event)).id;
});

ipcMain.handle('win:whoami', (event) => {
  assertTrusted(event);
  const win = senderWindow(event);
  return { id: win.id, kind: registry.get(win.id)?.kind ?? 'unknown', maximized: win.isMaximized() };
});

ipcMain.handle('windows:list', (event) => {
  assertTrusted(event);
  return [...registry].map(([id, info]) => ({ id, kind: info.kind }));
});

// 3. A window can't talk to another window directly. It asks main, and
//    main forwards the message to the target's webContents.
ipcMain.handle('win:send-to', (event, targetId, text) => {
  assertTrusted(event);
  const target = BrowserWindow.fromId(Number(targetId));
  if (!target || !registry.has(target.id)) throw new Error(`No window with id ${targetId}`);
  if (typeof text !== 'string' || text.length > 200) throw new Error('Message must be text (max 200 chars)');
  target.webContents.send('win:message', { from: senderWindow(event).id, text });
  return `delivered to window #${target.id}`;
});

// 4. Custom title-bar buttons for frameless windows.
ipcMain.on('win:control', (event, action) => {
  try { assertTrusted(event); } catch { return; }
  const win = senderWindow(event);
  if (action === 'minimize') win.minimize();
  else if (action === 'maximize') (win.isMaximized() ? win.unmaximize() : win.maximize());
  else if (action === 'close') win.close();
  else if (action === 'top') win.setAlwaysOnTop(!win.isAlwaysOnTop());
});

ipcMain.handle('state:get', (event) => {
  assertTrusted(event);
  let saved = null;
  try { saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf-8')); } catch {}
  return { file: STATE_FILE, saved, displays: screen.getAllDisplays().map((d) => ({ id: d.id, workArea: d.workArea, scale: d.scaleFactor })) };
});

ipcMain.handle('state:reset', (event) => {
  assertTrusted(event);
  fs.rmSync(STATE_FILE, { force: true });
  return 'deleted: restart the exercise to see the default size again';
});

// =============================================================
// LIFECYCLE
// =============================================================
app.whenReady().then(() => {
  const state = loadWindowState();
  mainWindow = createSecureWindow(__dirname, {
    title: 'Exercise 04: Windows',
    x: state.x, // undefined = let the OS centre it
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 700,
    minHeight: 500,
  });
  register(mainWindow, 'main');
  trackWindowState(mainWindow, { width: state.width, height: state.height });
  if (state.isMaximized) mainWindow.maximize();
  console.log(`[main] restored window state from ${STATE_FILE}`, state);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Open a CHILD and a MODAL window. Close the main window. What happens
//    to them? Now open a NORMAL one and close main. Difference?
// 2. Remove `-webkit-app-region: drag` from child.css. Can you still move
//    the frameless window? Then remove `no-drag` from the buttons: can you
//    still click them?
// 3. Move the main window, quit, run again: same place. Now edit
//    phase3-window-state.json (button "Show saved state" gives the path)
//    and set "x": 9000. Run again: where does the window appear?
// 4. Replace win:send-to with a direct channel: MessageChannelMain gives two
//    ports; send one to each window with webContents.postMessage(). After
//    that, the windows talk WITHOUT main in the middle.
// 5. Add `transparent: true` to the frameless window and make the body
//    background rgba(0,0,0,0.5). (Transparent windows can't be resized on
//    Windows. Why do you think apps rarely use them?)
