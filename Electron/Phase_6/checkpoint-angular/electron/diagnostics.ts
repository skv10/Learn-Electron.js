// =============================================================
// PHASE 5 · crash reporting + logging for Angular Desk
//
// Called as the FIRST thing in main.ts. Same setup as the Bug Lab
// (lessons 05 + 06), in TypeScript:
//
//   crashReporter  → minidumps in <userData>\Crashpad (kept local)
//   electron-log   → <userData>\logs\main.log, for main AND Angular
//
// electron-log is in "dependencies" (not devDependencies) because it runs
// in the installed app. Phase 4 lesson 01: dependencies ship, devDeps don't.
// =============================================================
import { app, crashReporter } from 'electron';
import log from 'electron-log/main';
import path from 'node:path';

/** Lines from main look like "(main) …". Import this instead of using console. */
export const mainLog = log.scope('main');

export function startDiagnostics(): void {
  // E2E tests (and you, when you want a clean start) can point the app at
  // an empty folder: DESK_USER_DATA=C:\temp\desk-test npm run prod
  const userData = process.env['DESK_USER_DATA'];
  if (userData) {
    app.setPath('userData', userData);
    app.setPath('crashDumps', path.join(userData, 'Crashpad'));
  }

  // 1. Crashes. Before ready, before windows: a crash before this line is lost.
  crashReporter.start({
    uploadToServer: false, // production: a submitURL you control, or Sentry (lesson 06)
    globalExtra: { appVersion: app.getVersion() },
  });

  // 2. Logs. initialize() injects electron-log's preload into every session,
  //    which gives Angular `window.__electronLog` (see LoggerService).
  log.initialize();
  log.transports.file.level = 'info';
  log.transports.console.level = app.isPackaged ? false : 'debug'; // no terminal when installed
  log.transports.file.maxSize = 1024 * 1024; // rotate to main.old.log at 1 MB

  // Uncaught exceptions / unhandled rejections in MAIN → the log, not a
  // scary Electron dialog. (Angular's errors arrive via LoggerService.)
  log.errorHandler.startCatching({ showDialog: false });
  // render-process-gone, did-fail-load, preload-error, … → the log.
  log.eventLogger.startLogging();

  mainLog.info(
    `starting ${app.getName()} ${app.getVersion()} · Electron ${process.versions.electron} · ` +
      `${app.isPackaged ? 'packaged' : 'dev'} · pid ${process.pid}`,
  );
}

/** For the About box and the E2E tests. */
export function logFilePath(): string {
  return log.transports.file.getFile().path;
}
