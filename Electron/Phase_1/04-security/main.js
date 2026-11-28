// =============================================================
// 04 - Security: the rules that keep an Electron app safe
// Run: npm run security
//
// WHY this matters: a normal website runs in a browser sandbox. An
// Electron app with Node access can delete files, install malware,
// read passwords... So if an attacker can run JavaScript in your page
// (XSS, a malicious npm package, a hacked CDN, a bad link), the damage
// depends ENTIRELY on these settings.
//
// The page has buttons that ATTACK this app. Every attack should fail.
// =============================================================
const { app, BrowserWindow, ipcMain, shell, session } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const { fileURLToPath } = require('url');

const SAFE_DIR = path.join(__dirname, 'safe-files');
const INDEX_HTML = path.join(__dirname, 'index.html');

// ---------- Rule 1: secure webPreferences (these are the defaults; be explicit) ----------
function createWindow() {
  const win = new BrowserWindow({
    width: 860,
    height: 900,
    title: 'Security Lab',
    backgroundColor: '#1e1e2e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,  // preload & page have separate JS worlds
      nodeIntegration: false,  // page cannot require() Node modules
      sandbox: true,           // renderer is an OS-sandboxed process
      webSecurity: true,       // keep same-origin policy ON
      // ❌ Never in production:
      // nodeIntegration: true, contextIsolation: false, webSecurity: false,
      // allowRunningInsecureContent: true, enableBlinkFeatures: ...
    },
  });
  win.loadFile(INDEX_HTML);
}

// ---------- Rule 2: validate WHO sent an IPC message ----------
// Even if a malicious iframe or a navigated page ends up in your window,
// it must not be allowed to call your handlers.
function isTrustedSender(event) {
  try {
    // fileURLToPath turns 'file:///C:/.../index.html' into 'C:\...\index.html'
    // (and throws for http:, https:, etc.)
    return fileURLToPath(event.senderFrame.url) === INDEX_HTML;
  } catch {
    return false;
  }
}

// ---------- Rule 3: validate WHAT was sent (inputs) ----------
// Bad: ipcMain.handle('read', (e, p) => fs.readFile(p))  → page can read ANY file
// Good: only allow plain file names inside one folder, and prove the final
//       path is still inside that folder (blocks ../../ "path traversal").
ipcMain.handle('safe:read-file', async (event, fileName) => {
  if (!isTrustedSender(event)) throw new Error('Untrusted sender');
  if (typeof fileName !== 'string' || fileName.length > 100) throw new Error('Invalid file name');

  const fullPath = path.resolve(SAFE_DIR, fileName);
  if (!fullPath.startsWith(SAFE_DIR + path.sep)) {
    console.warn(`[main] 🚫 BLOCKED path traversal attempt: "${fileName}" -> ${fullPath}`);
    throw new Error(`Blocked: "${fileName}" is outside the safe folder`);
  }
  return fsp.readFile(fullPath, 'utf-8');
});

// ---------- Rule 4: only open trusted URLs in the user's browser ----------
// shell.openExternal('file:///C:/Windows/System32/calc.exe') or a custom
// protocol could launch programs. Allow https + a host allowlist only.
const ALLOWED_HOSTS = new Set(['www.electronjs.org', 'angular.dev', 'github.com']);

ipcMain.handle('safe:open-link', async (event, url) => {
  if (!isTrustedSender(event)) throw new Error('Untrusted sender');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Not a valid URL');
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    console.warn(`[main] 🚫 BLOCKED openExternal: ${url}`);
    throw new Error(`Blocked: ${parsed.protocol}//${parsed.hostname} is not allowed`);
  }
  await shell.openExternal(parsed.href);
  return `Opened ${parsed.href} in your default browser`;
});

// ---------- Rule 5: block navigation and new windows ----------
// If an attacker makes your window navigate to their site, that site would
// run with your preload. So: stay on our page, and send links to the browser.
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event, url) => {
    if (url !== contents.getURL()) {
      console.warn(`[main] 🚫 BLOCKED navigation to ${url}`);
      event.preventDefault();
    }
  });

  contents.setWindowOpenHandler(({ url }) => {
    console.warn(`[main] 🚫 BLOCKED window.open(${url})`);
    return { action: 'deny' };
  });
});

app.whenReady().then(() => {
  // ---------- Rule 6: deny permission requests you don't need ----------
  // (camera, microphone, geolocation, notifications...)
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback) => {
    console.warn(`[main] 🚫 DENIED permission request: ${permission}`);
    callback(false);
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Rule 7 (CSP) is in index.html's <meta http-equiv="Content-Security-Policy">.
// Rule 8: keep Electron up to date. Every release patches Chromium security bugs.

// 🧪 TRY IT
// 1. Add 'angular.dev' links to the page and confirm they open, then try
//    'https://angular.dev.evil.com'. Why does a hostname Set beat url.includes()?
// 2. Temporarily set sandbox: false + nodeIntegration: true + contextIsolation: false,
//    then in DevTools run: require('fs').readdirSync('C:/')
//    That is what ANY XSS bug could do. Change the settings back afterwards!
