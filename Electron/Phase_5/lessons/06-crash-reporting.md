# Lesson 06: Crashes, hangs, and crashReporter

**Goal:** know the difference between an **exception** and a **crash**, react to a dying or frozen page, and collect crash dumps (minidumps) you can look at later.

## Run
```powershell
npm start        # section 5: Crash the page / Freeze the page / Crash MAIN
npm run crashes  # list the .dmp files on disk
```

## Exception vs crash
| | Exception | Crash |
|---|---|---|
| What | JavaScript `throw` | The **process dies** (access violation, out of memory, a native module bug, `process.crash()`) |
| JS handlers run? | yes (`try/catch`, `errorHandler`, lesson 05) | **no**: there's no JavaScript left |
| Leaves behind | a log line with a stack | a **minidump** (`.dmp`), if `crashReporter` was started |
| Examples here | *Throw in main*, *Throw in page* | *Crash the page*, *Crash MAIN* |

## crashReporter (top of `bug-lab/main.js`)
```js
crashReporter.start({
  uploadToServer: false,                              // keep dumps on this machine
  globalExtra: { lab: 'phase-5', appVersion: app.getVersion() },   // stored inside every dump
});
```
- Call it **as early as possible**, before `app.whenReady()`. A crash before `start()` is not recorded.
- It covers **all** processes: main, every renderer, GPU, utility processes.
- Dumps go to `app.getPath('crashDumps')`, by default `<userData>\Crashpad\reports\*.dmp`. (Crashpad, Chromium's crash handler, also keeps `metadata`, `settings.dat` and `attachments\` there.)
- To set a different folder, call `app.setPath('crashDumps', …)` **before** `start()`.

What really landed on disk in the E2E tests:
```
1 dump(s) in …\bug-lab-e2e-xhwU99\Crashpad
29/11/2026, 12:05:07 pm   445 KB  renderer  ecc26e61-2535-4d3f-afab-38827a927d5b.dmp
1 dump(s) in …\bug-lab-e2e-TlADjA\Crashpad
29/11/2026, 12:05:08 pm 34155 KB  browser   d29bfa44-1b65-4b4b-a062-b8d46ae047fa.dmp
```
`browser` = **main** (Chromium's name for it). The renderer dump is small; main's is ~34 MB because it includes much more memory. Inside every dump, as plain strings: `productName: Bug Lab`, `_version: 1.0.0`, `process_type: renderer`, and our `lab: phase-5`, `appVersion: 1.0.0`. That's what `npm run crashes` reads to show the type.

## Reacting to a dead page: `render-process-gone`
When a renderer dies, **the window stays open and shows nothing**: a white or black rectangle. Your user thinks the app froze. Always handle it:
```js
win.webContents.on('render-process-gone', (_event, details) => {
  mainLog.error('renderer gone', details);   // { reason: 'crashed', exitCode: -1073741819 }
  if (details.reason !== 'clean-exit') win.webContents.reload();   // or show an error page
});
```
| `reason` | Meaning |
|---|---|
| `crashed` | Native crash (the Bug Lab's `process.crash()`) |
| `oom` | Out of memory |
| `killed` | Killed from outside (e.g. Task Manager). Note: `webContents.forcefullyCrashRenderer()`, used by the checkpoint's E2E test, reported `crashed` with exit code `2` here |
| `launch-failed`, `integrity-failure` | Couldn't start, or the code was modified |
| `clean-exit` | Normal end, nothing to do |

`exitCode: -1073741819` is `0xC0000005`, Windows' *access violation*. App-wide, `app.on('render-process-gone')` and `app.on('child-process-gone')` (GPU, utility processes) exist too, and `log.eventLogger` logs them all for you.

**Unsaved work is lost** when a renderer crashes. That's one reason main should own important state (Phase 3: main tracks the file path), and a reason to autosave.

## A frozen page: `unresponsive`
*Freeze the page for 30 s* runs a busy loop: the page can't repaint, handle clicks, or answer IPC.
```js
win.on('unresponsive', () => mainLog.warn('window unresponsive'));   // you could offer "Wait / Reload"
win.on('responsive',   () => mainLog.info('window responsive again'));
```
What we measured: Chromium calls a page unresponsive only when **input goes unanswered for about 15 s**. With keys sent every 2 s, `unresponsive` fired at ~17 s and `responsive` when the loop ended at 45 s. **A freeze with no input never fires the event**, however long it is. So click or type in the page while it's frozen.

The cure for a frozen page is not to block it: heavy work goes to a Web Worker (page) or a `utilityProcess` / worker thread (main). That's Phase 6.

## Crashing MAIN
*Crash MAIN* calls `process.crash()` in main: **the whole app disappears**, no `will-quit`, no dialogs, no log line after the last one. Start the app again and click *List crash dumps*: there's a `browser` dump. The last lines of `main.log` (`trouble requested: main-crash`) tell you what the user was doing.

## Reading a minidump
A `.dmp` is a snapshot of the crashed process's threads, stacks and some memory. To get **function names** you need the **symbols** for that exact Electron version (Electron publishes them as `electron-v45.5.0-win32-x64-symbols.zip` on its GitHub releases page). Then open the dump in **Visual Studio** (*File → Open → .dmp*, set the symbol path) or **WinDbg** (`!analyze -v`). For a crash in your own JavaScript code that's rarely needed. For a crash in Electron, Chromium or a native module (`better-sqlite3`!), it's how you find the culprit or write a good bug report.

## Collecting crashes from users (production)
`uploadToServer: false` keeps dumps on the user's machine. To **collect** them:
| Option | How |
|---|---|
| Your own server | `crashReporter.start({ submitURL: 'https://crashes.example.com/submit' })`. Electron POSTs a multipart form with the dump + metadata. Open-source servers exist (e.g. Mozilla's Socorro, or a small Node endpoint storing files) |
| **Sentry** (`@sentry/electron`) | Collects JS errors from main **and** renderer, plus native crashes, with symbolication and grouping. Needs a Sentry account (has a free tier), so **not** set up here |
| Other services | BugSplat, Backtrace: similar, paid |

Whatever you choose: **ask the user's consent** (dumps contain memory, which can contain personal data), document it in your privacy policy, and attach the app version (`globalExtra`) so you know which build crashed.

## 🧪 TRY IT
1. *Crash the page* three times, then `npm run crashes`. Look at `main.log` for the matching `render-process-gone` lines.
2. Click **Freeze the page for 30 s**, then click and type in the page. After ~15 s, check the log for `window unresponsive`. Try again without touching anything: no event.
3. Move `crashReporter.start()` into `app.whenReady().then(…)`. Still works for later crashes? Now add `process.crash()` as the first line of `main.js`, **before** `start()`: is a dump written? (Remove it again afterwards!)
4. Change the `render-process-gone` handler to load a small `crashed.html` ("Something went wrong. [Reload]") instead of reloading straight away. Why can this be better than an automatic reload? (Hint: a page that crashes on load.)
