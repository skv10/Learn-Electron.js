// =============================================================
// EXERCISE 02: TRAY, NOTIFICATIONS, TASKBAR
// Run: npm run tray
//
// You learn:
//   1. A Tray icon with a tooltip and a context menu, and changing its image
//   2. "Close to tray": the X button hides the window instead of quitting
//      (and why you need an isQuitting flag for that)
//   3. Native notifications from MAIN (Notification class) and from the
//      RENDERER (the web `new Notification()`), and their click events
//   4. Taskbar extras on Windows: progress bar, overlay badge, flashing
// =============================================================
const { app, Tray, Menu, Notification, ipcMain } = require('electron');
const { createSecureWindow, assertTrusted } = require('../shared/window');
const { circleIcon } = require('../shared/icon');

let mainWindow;
let tray; // KEEP A REFERENCE: a Tray in a local variable gets garbage-collected and vanishes
let isQuitting = false;
let closeToTray = true;
let toldAboutTray = false;
let status = 'online';

const STATUS_COLORS = { online: 'green', away: 'yellow', busy: 'red' };

function log(...args) {
  console.log('[main]', ...args);
  mainWindow?.webContents.send('main:log', args.join(' '));
}

// ---------- Window ----------
function showWindow() {
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function toggleWindow() {
  if (mainWindow.isVisible() && mainWindow.isFocused()) mainWindow.hide();
  else showWindow();
}

function createWindow() {
  mainWindow = createSecureWindow(__dirname, { title: 'Exercise 02: Tray & Notifications', width: 900, height: 780 });

  // The X button. Without this handler the window is destroyed and (on
  // Windows) window-all-closed quits the app.
  mainWindow.on('close', (event) => {
    if (closeToTray && !isQuitting) {
      event.preventDefault(); // cancel the close…
      mainWindow.hide(); // …and just hide
      log('window hidden (still running in the tray)');
      if (!toldAboutTray) {
        toldAboutTray = true;
        notify('Still running', 'The app keeps running in the tray. Right-click the tray icon to quit.');
      }
    }
  });

  // Keep the tray menu's Show/Hide label correct.
  mainWindow.on('show', buildTrayMenu);
  mainWindow.on('hide', buildTrayMenu);
}

// ---------- Tray ----------
function buildTrayMenu() {
  if (!tray) return;
  const visible = mainWindow?.isVisible();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: visible ? 'Hide window' : 'Show window', click: () => (visible ? mainWindow.hide() : showWindow()) },
      { type: 'separator' },
      ...Object.keys(STATUS_COLORS).map((s) => ({
        label: s[0].toUpperCase() + s.slice(1),
        type: 'radio',
        checked: status === s,
        click: () => setStatus(s),
      })),
      { type: 'separator' },
      { label: 'Send a test notification', click: () => notify('From the tray', 'You clicked a tray menu item.') },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }, // the ONLY way out while closeToTray is on
    ]),
  );
}

function setStatus(s) {
  status = s;
  tray.setImage(circleIcon(STATUS_COLORS[s], 16)); // change the icon at runtime
  tray.setToolTip(`Phase 3 demo: ${s}`);
  buildTrayMenu();
  mainWindow.webContents.send('tray:status', s);
  log(`status → ${s}`);
}

function createTray() {
  tray = new Tray(circleIcon(STATUS_COLORS[status], 16));
  tray.setToolTip('Phase 3 demo: online');

  // Windows/Linux convention: LEFT click opens the app, RIGHT click the menu.
  // (setContextMenu handles the right click for us.) On macOS, any click
  // opens the menu, and 'click' fires only if there's no context menu.
  tray.on('click', () => {
    log('tray clicked');
    toggleWindow();
  });
  buildTrayMenu();
}

// ---------- Notifications (from main) ----------
function notify(title, body, { silent = false } = {}) {
  if (!Notification.isSupported()) {
    log('notifications are not supported on this system');
    return;
  }
  const n = new Notification({
    title,
    body,
    silent,
    icon: circleIcon('blue', 64), // NativeImage or a file path
  });
  // The events tell you what the user did. 'click' = they clicked the toast.
  n.on('show', () => log(`notification shown: "${title}"`));
  n.on('click', () => {
    log(`notification clicked: "${title}"`);
    showWindow(); // the usual reaction: bring the app forward
    mainWindow.webContents.send('notification:clicked', title);
  });
  n.on('close', () => log(`notification closed: "${title}"`));
  n.on('failed', (_e, err) => log(`notification FAILED: ${err}`)); // Windows only
  n.show();
  // Keep `n` alive until it's gone, or its events may never fire. Here the
  // closures hold it; in bigger apps keep active notifications in a Set.
}

// ---------- IPC ----------
ipcMain.handle('notify', (event, { title, body, silent }) => {
  assertTrusted(event);
  if (typeof title !== 'string' || typeof body !== 'string') throw new Error('title/body must be text');
  notify(title.slice(0, 80), body.slice(0, 300), { silent: Boolean(silent) });
});

ipcMain.handle('tray:set-status', (event, s) => {
  assertTrusted(event);
  if (!(s in STATUS_COLORS)) throw new Error(`Unknown status: ${s}`);
  setStatus(s);
});

ipcMain.handle('settings:close-to-tray', (event, value) => {
  assertTrusted(event);
  closeToTray = Boolean(value);
  log(`close to tray: ${closeToTray}`);
});

ipcMain.handle('window:hide', (event) => {
  assertTrusted(event);
  mainWindow.hide();
});

// Taskbar: a fake 5-second "download" with a progress bar on the taskbar button.
ipcMain.handle('taskbar:progress', (event) => {
  assertTrusted(event);
  let p = 0;
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      p += 0.05;
      if (p >= 1) {
        clearInterval(timer);
        mainWindow.setProgressBar(-1); // -1 removes the bar
        mainWindow.flashFrame(!mainWindow.isFocused()); // flash if the user looked away
        notify('Download complete', 'The fake 5-second download finished.');
        resolve('done');
      } else {
        // Windows modes: 'normal' green, 'paused' yellow, 'error' red, 'indeterminate'
        mainWindow.setProgressBar(p, { mode: p > 0.7 ? 'paused' : 'normal' });
      }
    }, 250);
  });
});

ipcMain.handle('taskbar:badge', (event, count) => {
  assertTrusted(event);
  const n = Number(count) || 0;
  if (process.platform === 'win32') {
    // Windows has no number badge: you draw a small overlay icon instead.
    mainWindow.setOverlayIcon(n > 0 ? circleIcon('red', 16) : null, n > 0 ? `${n} unread` : '');
  } else {
    app.setBadgeCount(n); // macOS dock / some Linux launchers
  }
  return n;
});

ipcMain.handle('taskbar:flash', (event) => {
  assertTrusted(event);
  // Flashing only makes sense when the window ISN'T focused, so hide it
  // behind other windows first: minimise, then flash.
  mainWindow.minimize();
  mainWindow.flashFrame(true);
  log('flashing the taskbar button (click it to stop)');
});

// ---------- Lifecycle ----------
// `before-quit` fires for app.quit(), Ctrl+Q roles, OS shutdown… Set the
// flag here so the 'close' handler lets the window really close.
app.on('before-quit', () => {
  isQuitting = true;
});

app.whenReady().then(() => {
  createWindow();
  createTray();
  mainWindow.on('focus', () => mainWindow.flashFrame(false)); // stop flashing once seen
});

// While close-to-tray is on, the window never really closes, so this only
// fires when it's off or we're quitting.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. Move `let tray` INSIDE createTray() (a local variable). Wait a minute,
//    or force GC: the tray icon disappears. Why?
// 2. Delete the before-quit handler. Now choose Quit from the tray menu. What
//    happens, and why? (Hint: app.quit() first tries to CLOSE every window.)
// 3. Turn on Windows "Do not disturb" (Focus assist) and send a notification.
//    The 'show' event still fires, but nothing appears. Your app CAN'T
//    force it: don't build features that rely on the user seeing a toast.
// 4. Add a "Pause" item to the tray menu that calls
//    mainWindow.setProgressBar(0.5, { mode: 'paused' }).
// 5. (Packaging preview) On Windows, the notification header says
//    "electron.app.Electron". After packaging (Phase 4) it shows your app
//    name. That comes from app.setAppUserModelId(), which the installer
//    matches with a Start-menu shortcut.
