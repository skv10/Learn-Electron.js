# Lesson 05: Logging with electron-log

**Goal:** one log file on the user's machine that tells you what happened, from main **and** from the page, including the errors nobody saw.

## Run
```powershell
npm start            # section 4: click the log buttons, then "Show log ↻"
npm run logs         # where the log is + its last 25 lines
npm run logs -- "Angular Desk" 50     # the checkpoint's log
```

## Why a log file
An installed app has **no terminal** (so `console.log` in main goes nowhere) and **no open DevTools** (so page errors are seen by nobody). When a user writes "it didn't save", the log file is all you'll have. Ask them to send `%APPDATA%\<App name>\logs\main.log`.

## The setup (top of `bug-lab/main.js`)
```js
const log = require('electron-log/main');
log.initialize();                          // gives pages window.__electronLog (see below)
log.transports.file.level = 'info';        // file: info and above
log.transports.console.level = 'debug';    // terminal (dev only)
log.transports.file.maxSize = 1024 * 1024; // past 1 MB: main.log → main.old.log, start fresh
log.errorHandler.startCatching({ showDialog: false, onError(...) {...} });  // uncaught errors in main
log.eventLogger.startLogging();            // crashes, failed loads, preload errors, for every window

const mainLog = log.scope('main');         // lines look like "(main) …"
mainLog.info('starting');
```
| Where | Default path (Windows) |
|---|---|
| File | `%APPDATA%\<productName>\logs\main.log` (= `<userData>\logs`) |
| Old file | `main.old.log` (one rotation, so at most ~2 MB on disk) |
| Console | The terminal that started Electron (dev) |

Levels, most to least important: `error, warn, info, verbose, debug, silly`. A transport writes a message if it's **at or above** its level. Use `info` for "what happened" (started, opened, saved, exported), `warn` for "odd but handled", `error` for failures, `debug` for detail you only want while developing.

## How the PAGE writes to the same file
`log.initialize()` registers a small preload of electron-log's **own** in every session. It exposes `window.__electronLog` (with `contextBridge`, so it works with `contextIsolation` + `sandbox`). Each call becomes an IPC message, and main writes it to the file:
```
renderer.js  __electronLog.info('page: info button clicked', {...})
   → electron-log's preload → IPC '__ELECTRON_LOG__' → main → main.log
```
In Angular, `import log from 'electron-log/renderer'` does the same through the bundler. The checkpoint instead wraps `window.__electronLog` in a **`LoggerService`** (console fallback in a browser, one thing to mock in tests), the same idea as `ElectronService`.

> **Security note:** that preload is added to **every** page in the session, including any remote page you might load. Any page can then write to your log file (not read it). Fine for an app that only loads its own pages, which is what Phase 1 told you to do anyway.

## Catching what nobody catches
| Error | Who catches it | In the Bug Lab |
|---|---|---|
| Uncaught exception in **main** | `log.errorHandler.startCatching()` | **Throw in main** |
| Unhandled promise rejection in **main** | same | **Unhandled rejection in main** |
| Uncaught error in the **page** | `window.addEventListener('error', …)` → `__electronLog.error` | **Throw in page** |
| Unhandled rejection in the **page** | `window.addEventListener('unhandledrejection', …)` | BUG 4 ends up here! |
| Error inside **Angular** | an `ErrorHandler` (checkpoint: `LoggingErrorHandler`) | checkpoint: *Throw a test error* |
| Page crash, failed load, preload error | `log.eventLogger.startLogging()` | **Crash the page** |

A real log after the E2E tests (trimmed):
```
[2026-11-29 11:57:17.037] [info]  (main) starting Bug Lab 1.0.0 (Electron 45.5.0, pid 21660)
[2026-11-29 11:57:17.167] [error]        page: unhandled rejection TypeError: Cannot read properties of undefined (reading 'split')
    at file:///C:/Learn_electron/Electron/Phase_5/bug-lab/renderer.js:36:38
[2026-11-29 11:57:17.921] [info]  (main) measured C:\…\bug-lab: 0 files, 0 bytes
[2026-11-29 11:57:24.219] [error]        Unhandled Error: Bug Lab: uncaught exception in main
    at Timeout._onTimeout (C:\…\bug-lab\main.js:246:15)
[2026-11-29 11:57:24.650] [error]        App#render-process-gone: { reason: 'crashed', exitCode: -1073741819, webContents: { id: 1, url: 'file:///…/index.html' } }
[2026-11-29 11:57:24.652] [error] (main) renderer gone { reason: 'crashed', exitCode: -1073741819 }
```
BUG 4 and BUG 2 are both visible in the log **without** opening a debugger. That's the point of logging.

### Careful: catching uncaught exceptions changes behaviour
Without a handler, Electron shows *"A JavaScript error occurred in the main process"* and the app usually stays half-alive. With `startCatching()`, the error is logged and the process **keeps running**, possibly in a broken state. For a production app, decide deliberately: log it, then maybe tell the user and `app.relaunch(); app.exit()` for errors you can't recover from. (Comment out `startCatching` and click *Throw in main* to see Electron's default.)

## What to log, what never to log
✅ App start (version, Electron version, packaged or not), files opened/saved (**names/paths**), IPC failures with stacks, crashes, updates (Phase 4 updater), slow operations with timings.
❌ **File contents, passwords, tokens, personal data.** The log is a plain text file that users email to you, and support tickets get forwarded. The checkpoint logs `opened todo.md (11 bytes)`, never the text.

## Gotchas found while building this
1. **`{processType}` in the file format says `main` for renderer lines too**, because the message is formatted after it reaches main. Tag page lines yourself: the Bug Lab writes `page: …`, the checkpoint writes `(angular) …`.
2. **An `Error` passed to `__electronLog` loses its stack.** Checked: *log.error from page* (`__electronLog.error('page: something failed', new Error('example error'))`) is logged as just `Error: example error`, with no stack lines. Send `error.stack` as a string instead: `renderer.js`'s error listeners and the checkpoint's `LoggerService` do.
3. **E2E tests read the log file** (`waitForLog(file, text)`), which is a cheap and very effective assertion: "did main hear about it?"
4. **`log.transports.console.level = false` in packaged builds** (checkpoint): nobody sees the console there, and writing to it isn't free.

## Remote logging (and why it's off)
electron-log has a **remote transport** (`log.transports.remote.url = …`) that POSTs every message to a server. Services like Datadog, Sentry or your own endpoint can collect them. It's **not** used here: it needs a server or an account, and sending logs off the user's machine needs their consent (privacy laws, company policy). The local file + "send us your log" is the honest default.

## 🧪 TRY IT
1. Click each red button in section 4, then **Show log ↻**. Match each line to the table above.
2. `npm run logs`. Find the folder in Explorer. Set `log.transports.file.maxSize = 2000` in `main.js`, restart, click *log.info* 30 times. What happens to `main.old.log`?
3. Change `log.transports.file.level` to `'warn'`. Which lines disappear from the file but still show in the terminal?
4. Add `log.scope('ipc')` and use it in `handle()`. What do the lines look like now?
