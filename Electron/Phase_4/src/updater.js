// =============================================================
// AUTO-UPDATE with electron-updater (lesson 07)
//
// How it works:
//   1. electron-builder writes  resources\app-update.yml  into the packaged
//      app. It holds the `publish` settings from electron-builder.yml
//      (here: provider "generic", url http://127.0.0.1:8765/).
//   2. checkForUpdates() downloads  <url>/latest.yml  and compares its
//      `version` with app.getVersion(). Higher = an update is available.
//   3. downloadUpdate() downloads the new installer named in latest.yml and
//      checks its sha512 (also in latest.yml), so a broken or tampered
//      download is rejected.
//   4. quitAndInstall() closes the app, runs the new installer silently
//      (/S --updated) and starts the new version.
//
// The page drives each step with a button so you can watch them.
// Real apps usually call autoUpdater.checkForUpdatesAndNotify() at startup.
// =============================================================
const { app } = require('electron');
const { autoUpdater } = require('electron-updater');

function setup(ipcMain, getWindow) {
  /** Push an event to the page (IPC pattern 3) and log it in the terminal. */
  const emit = (type, data = {}) => {
    console.log(`[updater] ${type}`, Object.keys(data).length ? data : '');
    getWindow()?.webContents.send('update:event', { type, ...data });
  };

  autoUpdater.autoDownload = false; // wait for the user's click (step 3)
  autoUpdater.autoInstallOnAppQuit = true; // a downloaded update installs on quit anyway
  // Differential downloads fetch only the changed blocks (using the
  // .blockmap files). Our tiny update server doesn't support HTTP Range
  // requests, so always download the full installer. Real servers
  // (GitHub Releases, S3, nginx) support it, so leave this on there.
  autoUpdater.disableDifferentialDownload = true;

  // electron-updater logs through any object with info/warn/error/debug
  autoUpdater.logger = {
    info: (m) => emit('log', { message: String(m) }),
    warn: (m) => emit('log', { message: `WARN ${m}` }),
    error: (m) => emit('log', { message: `ERROR ${m}` }),
    debug: () => {},
  };

  autoUpdater.on('checking-for-update', () => emit('checking'));
  autoUpdater.on('update-available', (info) => emit('available', { version: info.version, releaseDate: info.releaseDate }));
  autoUpdater.on('update-not-available', (info) => emit('not-available', { version: info.version }));
  autoUpdater.on('download-progress', (p) =>
    emit('progress', { percent: Math.round(p.percent), transferred: p.transferred, total: p.total }),
  );
  autoUpdater.on('update-downloaded', (info) => emit('downloaded', { version: info.version }));
  autoUpdater.on('error', (err) => emit('error', { message: err.message }));

  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged && !autoUpdater.forceDevUpdateConfig) {
      emit('error', {
        message:
          'Updates only work in the INSTALLED app (it needs resources\\app-update.yml). ' +
          'Install dist\\update-v1\\packaging-lab-setup-1.0.0.exe and click again there.',
      });
      return null;
    }
    const result = await autoUpdater.checkForUpdates();
    return result?.updateInfo?.version ?? null;
  });
  ipcMain.handle('update:download', () => autoUpdater.downloadUpdate());
  ipcMain.handle('update:install', () => {
    // isSilent=true: no installer UI; isForceRunAfter=true: start the new version
    setImmediate(() => autoUpdater.quitAndInstall(true, true));
  });
}

module.exports = { setup };

// 🧪 TRY IT
// 1. Stop the update server (Ctrl+C) and click "Check". Read the error:
//    this is what users see when your server is down. Your app must keep
//    working without updates.
// 2. Edit dist\update-v2\latest.yml and change one character of `sha512`.
//    Download again: electron-updater refuses the file (checksum mismatch).
// 3. Build a v1.0.2 (copy the update:v2 script with version 1.0.2 and a new
//    output folder), serve THAT folder, and update 1.0.0 → 1.0.2 directly.
//    Updates don't have to go through every version in between.
