// =============================================================
// EXERCISE 07: OS INTEGRATION
// Run: npm run os
//
// You learn:
//   1. Single-instance lock: a second launch focuses the FIRST window
//   2. Deep links: myapp://… URLs that open your app (custom protocol
//      registered with the OS), cold start vs. already running
//   3. shell: open links in the browser (allowlisted!), open files/folders,
//      show in Explorer, move to Recycle Bin
//   4. clipboard: text, HTML, images (a screenshot of this window)
//   5. globalShortcut: a hotkey that works even when the app is NOT focused
//   6. System events: lock/unlock, sleep/resume, idle time, dark mode
// =============================================================
const { app, ipcMain, shell, clipboard, ClipboardItem, globalShortcut, powerMonitor, nativeTheme } = require('electron');
const fs = require('fs');
const path = require('path');
// shared/window.js sets userData FIRST. That matters: the single-instance
// lock is per userData folder.
const { createSecureWindow, assertTrusted } = require('../shared/window');

const PROTOCOL = 'phase3-demo'; // links look like phase3-demo://open?note=42
const HOTKEY = 'CommandOrControl+Alt+K';
let mainWindow;
const earlyEvents = []; // things that happened before the page was ready

function send(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send(channel, payload);
  } else {
    earlyEvents.push([channel, payload]);
  }
}

function focusWindow() {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

// =============================================================
// 1. SINGLE INSTANCE (must run before 'ready')
// =============================================================
// The first instance gets the lock. Any later launch fails to get it, and
// Electron passes its command line to the FIRST instance ('second-instance'
// below). The second one must quit immediately.
const gotLock = app.requestSingleInstanceLock({ startedAt: new Date().toISOString() });
if (!gotLock) {
  console.log('[main] another instance is running: handing over and quitting');
  app.quit();
} else {
  app.on('second-instance', (_event, argv, workingDirectory, additionalData) => {
    console.log('[main] second-instance', argv);
    focusWindow();
    send('os:event', { type: 'second-instance', argv, workingDirectory, additionalData });
    const url = findDeepLink(argv);
    if (url) handleDeepLink(url, 'second launch (app was already running)');
  });
}

// =============================================================
// 2. DEEP LINKS
// =============================================================
// On Windows/Linux the OS STARTS A NEW PROCESS with the URL as a command
// line argument. Thanks to the lock above, that becomes 'second-instance'
// in the running app. On macOS it's the 'open-url' event instead.
function findDeepLink(argv) {
  return argv.find((arg) => arg.startsWith(`${PROTOCOL}://`));
}

function handleDeepLink(rawUrl, how) {
  // Treat the URL like any untrusted input: any website can link to it!
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return;
  }
  const action = url.hostname; // phase3-demo://open?note=42 → "open"
  const params = Object.fromEntries(url.searchParams);
  if (!['open', 'hello'].includes(action)) {
    console.warn(`[main] ignored deep link with unknown action: ${rawUrl}`);
    return;
  }
  console.log(`[main] deep link (${how}): ${action}`, params);
  send('os:event', { type: 'deep-link', how, url: rawUrl, action, params });
}

app.on('open-url', (event, url) => {
  // macOS only
  event.preventDefault();
  handleDeepLink(url, 'open-url (macOS)');
});

function registerProtocol() {
  // In DEV, the OS must run "electron.exe <path to main.js> <url>", so we
  // pass both. A packaged app is a single .exe and needs no arguments.
  // (This writes to HKEY_CURRENT_USER\Software\Classes\phase3-demo.)
  // Many examples use process.argv[1] as that path. It breaks as soon as a
  // flag comes before the script (e.g. electron --inspect main.js), so we
  // use this file's own path instead.
  return app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, protocolArgs());
}

function protocolArgs() {
  return process.defaultApp ? [__filename] : [];
}

ipcMain.handle('protocol:status', (event) => {
  assertTrusted(event);
  return { protocol: PROTOCOL, registered: app.isDefaultProtocolClient(PROTOCOL, process.execPath, protocolArgs()) };
});
ipcMain.handle('protocol:register', (event) => {
  assertTrusted(event);
  return registerProtocol();
});
ipcMain.handle('protocol:unregister', (event) => {
  assertTrusted(event);
  return app.removeAsDefaultProtocolClient(PROTOCOL, process.execPath, protocolArgs());
});
ipcMain.handle('protocol:test', async (event, note) => {
  assertTrusted(event);
  // Same as clicking the link in a browser or typing it in Win+R.
  await shell.openExternal(`${PROTOCOL}://open?note=${encodeURIComponent(String(note).slice(0, 20))}`);
  return 'link opened: Windows starts a 2nd instance, which hands the URL to this one';
});

// =============================================================
// 3. SHELL
// =============================================================
// openExternal with an untrusted URL can run programs (file://, custom
// protocols, ms-settings:…). Allow only https to sites you expect.
const ALLOWED_HOSTS = ['www.electronjs.org', 'github.com', 'developer.mozilla.org'];

ipcMain.handle('shell:open-url', async (event, rawUrl) => {
  assertTrusted(event);
  const url = new URL(rawUrl); // throws on garbage
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.includes(url.hostname)) {
    throw new Error(`Blocked: ${url.protocol}//${url.hostname} is not on the allowlist`);
  }
  await shell.openExternal(url.toString());
  return `opened ${url} in your default browser`;
});

ipcMain.handle('shell:open-userdata', async (event) => {
  assertTrusted(event);
  const err = await shell.openPath(app.getPath('userData'));
  if (err) throw new Error(err);
  return app.getPath('userData');
});

const DEMO_FILE = path.join(app.getPath('temp'), 'phase3-demo.txt');
ipcMain.handle('shell:file-demo', async (event, action) => {
  assertTrusted(event);
  if (action === 'create') {
    fs.writeFileSync(DEMO_FILE, `Created ${new Date().toLocaleString()} by exercise 07\n`);
    return `created ${DEMO_FILE}`;
  }
  if (!fs.existsSync(DEMO_FILE)) throw new Error('Create the demo file first');
  if (action === 'open') {
    // Opens with the DEFAULT app for .txt (Notepad), like double-clicking it.
    const err = await shell.openPath(DEMO_FILE);
    if (err) throw new Error(err);
    return 'opened with the default app';
  }
  if (action === 'reveal') {
    shell.showItemInFolder(DEMO_FILE);
    return 'Explorer opened with the file selected';
  }
  if (action === 'trash') {
    await shell.trashItem(DEMO_FILE);
    return 'moved to the Recycle Bin';
  }
  throw new Error(`Unknown action ${action}`);
});

ipcMain.handle('shell:beep', (event) => {
  assertTrusted(event);
  shell.beep();
});

// =============================================================
// 4. CLIPBOARD (Electron 45: the async, web-style API)
// =============================================================
// Since Electron 45 the main-process clipboard looks like the browser's
// navigator.clipboard: everything is async, and data is a list of
// ClipboardItems keyed by MIME type ('text/plain', 'text/html', 'image/png').
// (Older tutorials show clipboard.readImage() / writeHTML() /
// availableFormats(): those no longer exist.)
// Main can use it without focus or permission prompts, unlike the page.

ipcMain.handle('clipboard:write', async (event, kind, value) => {
  assertTrusted(event);
  if (typeof value !== 'string' || value.length > 10_000) throw new Error('Text only, max 10,000 chars');
  if (kind === 'text') {
    await clipboard.writeText(value);
  } else if (kind === 'html') {
    // ONE item, SEVERAL formats. Word pastes the HTML (bold!), Notepad the
    // plain text. Each app picks the richest format it understands.
    const html = `<b>${value.replace(/</g, '&lt;')}</b> <i>(from Electron)</i>`;
    await clipboard.write([new ClipboardItem({ 'text/plain': value, 'text/html': html })]);
  } else {
    throw new Error(`Unknown kind ${kind}`);
  }
  return clipboardTypes();
});

async function clipboardTypes() {
  return (await clipboard.read()).flatMap((item) => item.types);
}

ipcMain.handle('clipboard:read', async (event) => {
  assertTrusted(event);
  const result = { types: [], text: '', html: '', image: null };
  for (const item of await clipboard.read()) {
    result.types.push(...item.types);
    // getType() returns a Blob (the same class the browser uses)
    if (item.types.includes('text/plain')) result.text = await (await item.getType('text/plain')).text();
    if (item.types.includes('text/html')) result.html = await (await item.getType('text/html')).text();
    if (item.types.includes('image/png')) {
      const png = Buffer.from(await (await item.getType('image/png')).arrayBuffer());
      result.image = `data:image/png;base64,${png.toString('base64')}`; // the page shows it in an <img>
    }
  }
  return result;
});

ipcMain.handle('clipboard:screenshot', async (event) => {
  assertTrusted(event);
  const img = await event.sender.capturePage(); // a NativeImage of the page
  const small = img.resize({ width: Math.min(480, img.getSize().width) });
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([small.toPNG()], { type: 'image/png' }) })]);
  const { width, height } = small.getSize();
  return `copied a ${width}×${height} screenshot of this window: paste it into Paint (Ctrl+V)`;
});

ipcMain.handle('clipboard:clear', (event) => {
  assertTrusted(event);
  clipboard.clear();
});

// =============================================================
// 5. GLOBAL SHORTCUT
// =============================================================
// Menu accelerators (exercise 01) only work while YOUR window is focused.
// A global shortcut works everywhere: in the browser, in Word, on the
// desktop. Use sparingly: you're stealing that key combo from every app.
ipcMain.handle('hotkey:toggle', (event, on) => {
  assertTrusted(event);
  if (!on) {
    globalShortcut.unregister(HOTKEY);
    return { hotkey: HOTKEY, registered: false };
  }
  const ok = globalShortcut.register(HOTKEY, () => {
    console.log(`[main] global hotkey ${HOTKEY}`);
    focusWindow();
    send('os:event', { type: 'hotkey', hotkey: HOTKEY, at: new Date().toLocaleTimeString() });
  });
  // false = another app already owns that combination. Tell the user.
  if (!ok) throw new Error(`${HOTKEY} is already taken by another app`);
  return { hotkey: HOTKEY, registered: globalShortcut.isRegistered(HOTKEY) };
});

// Global shortcuts outlive windows: always release them on exit.
app.on('will-quit', () => globalShortcut.unregisterAll());

// =============================================================
// 6. SYSTEM EVENTS
// =============================================================
function watchSystem() {
  for (const type of ['suspend', 'resume', 'lock-screen', 'unlock-screen', 'on-ac', 'on-battery', 'shutdown']) {
    powerMonitor.on(type, () => {
      console.log(`[main] powerMonitor: ${type}`);
      send('os:event', { type: 'power', event: type, at: new Date().toLocaleTimeString() });
    });
  }
  nativeTheme.on('updated', () => send('os:event', { type: 'theme', dark: nativeTheme.shouldUseDarkColors }));
}

ipcMain.handle('system:info', (event) => {
  assertTrusted(event);
  return {
    idleSeconds: powerMonitor.getSystemIdleTime(), // seconds since the last mouse/keyboard input
    idleState: powerMonitor.getSystemIdleState(60), // 'active' | 'idle' | 'locked' | 'unknown'
    onBattery: powerMonitor.isOnBatteryPower(),
    darkMode: nativeTheme.shouldUseDarkColors,
    locale: app.getLocale(),
    systemLocale: app.getSystemLocale(),
  };
});

// =============================================================
// LIFECYCLE
// =============================================================
if (gotLock) {
  app.whenReady().then(() => {
    watchSystem();
    mainWindow = createSecureWindow(__dirname, { title: 'Exercise 07: OS integration', width: 1100, height: 900 });
    mainWindow.webContents.on('did-finish-load', () => {
      for (const [channel, payload] of earlyEvents.splice(0)) mainWindow.webContents.send(channel, payload);
    });

    // COLD START from a link: the URL is in OUR OWN command line.
    const startUrl = findDeepLink(process.argv);
    if (startUrl) handleDeepLink(startUrl, 'cold start (app was not running)');
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// 🧪 TRY IT
// 1. With this exercise running, run `npm run os` again in a second
//    terminal. The second one quits at once, and THIS window logs
//    'second-instance' with its command line.
// 2. Register the protocol, close the app, then press Win+R and run:
//      phase3-demo://hello?from=run-dialog
//    The app starts (cold start). Now run it again while it's open.
//    Remember to click "Unregister" when you're done.
// 3. Try "Open URL" with  file:///C:/Windows/System32/calc.exe  and with
//    https://evil.example.com. Both are blocked. Now imagine there was no
//    allowlist and a compromised page called openExternal(...).
// 4. Register the hotkey, click on another app (e.g. your browser), press
//    Ctrl+Alt+K. Then try registering a combo Windows owns, like
//    'Super+L' or 'Alt+Tab'.
// 5. Lock your PC (Win+L) and unlock it: check the event log.
// 6. Auto-start on login: app.setLoginItemSettings({ openAtLogin: true }).
//    In dev, this would start electron.exe without your app path, so try it
//    after packaging (Phase 4).
