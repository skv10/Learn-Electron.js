# Phase 3: Desktop Features (Practical)

Nine small Electron apps, one per group of desktop features from the plan, then a **checkpoint** that adds a native menu, a tray icon and saving to disk to the **Phase 2 Angular app**.

Exercises 01–09 use plain HTML/JS again, like Phase 1, so you see each API on its own, without Angular in the way. The checkpoint shows how the same features fit into a real Angular + TypeScript project.

**For each exercise:** run it → use the window → watch the **terminal** (main-process logs) → read `main.js`, `preload.js`, `renderer.js` in that order → do the 🧪 TRY IT tasks at the bottom of `main.js`.

> The plan says *"Learn the features your project actually needs. Ask your team which ones apply."*
> Do 01, 03 and 05 for sure. They're in almost every app. Then pick the others your project needs.

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_3
npm install
npm run menus        # the first run of any exercise downloads Electron (~100 MB)
```
For the checkpoint (a separate Angular project with its own `node_modules`):
```powershell
cd 10-checkpoint-angular
npm install
npm run prod         # or: npm start (dev mode, needs port 4200 free)
```

## Exercises

| # | Run | You learn |
|---|---|---|
| 01 | `npm run menus` | App menu from a template: **roles**, accelerators, checkbox/radio items, `id` + `getMenuItemById`, rebuilding for *Open Recent*. Context menus: automatic for text (spelling!) and custom ones that **return the choice** to the page |
| 02 | `npm run tray` | `Tray` (icon, tooltip, menu, changing the image), **close to tray** with the `isQuitting` flag, `Notification` from main vs. the web API, taskbar progress / overlay badge / flashing |
| 03 | `npm run dialogs` | Open (files, multi, folders, filters), Save, message boxes (buttons, `defaultId`/`cancelId`, checkbox), `showErrorBox`, modal vs. not, **why `*Sync` dialogs freeze main**, "unsaved changes?" on close |
| 04 | `npm run windows` | Several windows tracked in main, **child vs. modal**, window→main→window messages, **frameless** (`-webkit-app-region`), **title-bar overlay**, saving/restoring size + position (off-screen and DPI traps) |
| 05 | `npm run files` | **`app.getPath()`** table, notes in `userData` with safe names, **atomic writes**, `fs.watch`, Recycle Bin, **drag files in** (`webUtils.getPathForFile`) and **out** (`startDrag`) |
| 06 | `npm run storage` | **electron-store** (schema, defaults, change events) for settings; **SQLite** with `better-sqlite3`: prepared statements, **migrations** with `user_version`, transactions (156 ms → 10 ms) |
| 07 | `npm run os` | **Single-instance lock**, **deep links** (`phase3-demo://`), `shell` with a URL **allowlist**, clipboard (text/HTML/images), **global shortcut**, lock/sleep/idle/theme events |
| 08 | `npm run print` | `print()` dialog, printer list, **`printToPDF`** (page size, margins, header/footer with page numbers), the **hidden-window report** pattern, `@media print` |
| 09 | `npm run offline` | A complete offline strategy: **cache** for reads, **outbox** for writes, exponential **backoff**, **idempotency keys**, and why `navigator.onLine` isn't enough |
| ✅ | `npm run checkpoint` / `checkpoint:prod` | **Checkpoint:** the Phase 2 Angular app + native menu, tray icon, Save / Save As to disk. See [10-checkpoint-angular/README.md](10-checkpoint-angular/README.md) |

Useful keys in every window: **Ctrl+Shift+I** opens DevTools, **Ctrl+R** reloads. Exercise 01 replaces the default menu, so there it's **View → Toggle Developer Tools**.

## Where things are stored
All exercises share one userData folder: `%APPDATA%\phase-3-desktop-features`. It contains `settings.json`, `phase3.db`, `notes\`, `phase3-window-state.json`, and the offline cache and outbox. Delete the folder to start over.

Why it's set by hand in `shared/window.js`: we start `electron 01-menus/main.js` with no `package.json` next to it. Electron would then call the app "Electron" and use `%APPDATA%\Electron`, which every unnamed Electron app shares. A packaged app gets its own folder from `package.json` (Phase 4).

## Cheat sheet: which API for what

| I want to… | Use | Exercise |
|---|---|---|
| Add a File/Edit/View menu | `Menu.buildFromTemplate` + `Menu.setApplicationMenu` | 01 |
| Have copy/paste work | Keep an **Edit** menu with roles (macOS needs it) | 01 |
| Right-click menu on text | `webContents.on('context-menu')` | 01 |
| Right-click menu on my own items | page → `invoke` → `menu.popup({ callback })` | 01 |
| Run in the background | `Tray` + hide on `close` + `isQuitting` | 02 |
| Tell the user something happened | `new Notification({...}).show()` (main) | 02 |
| Pick a file/folder | `dialog.showOpenDialog(win, …)`, **never** a path typed by the page | 03 |
| Warn before losing work | `win.on('close')` → `preventDefault` → async dialog → `close()` again | 03 |
| Custom title bar | `frame: false` or `titleBarStyle: 'hidden'` + `titleBarOverlay` | 04 |
| Remember window size | `getNormalBounds()` + `isMaximized()` → JSON in `userData`, check it's on-screen | 04 |
| Save user files | `app.getPath('userData')` (never next to the .exe, which is read-only once packaged) | 05 |
| Not corrupt files on a crash | write temp file → `rename` | 05 |
| Get the path of a dropped file | `webUtils.getPathForFile(file)` in the **preload** | 05 |
| Store settings | `electron-store` | 06 |
| Store records / offline data | SQLite (`better-sqlite3`) in main | 06 |
| Open a link in the browser | `shell.openExternal(url)` after an **allowlist** check | 07 |
| Only one copy of the app | `app.requestSingleInstanceLock()` + `second-instance` | 07 |
| `myapp://` links | `setAsDefaultProtocolClient` + `second-instance` (Win/Linux) / `open-url` (macOS) | 07 |
| Hotkey when the app isn't focused | `globalShortcut.register` (+ `unregisterAll` on quit) | 07 |
| Make a PDF | `webContents.printToPDF()`, often in a hidden window | 08 |
| Keep working offline | cache + outbox + backoff + idempotency keys | 09 |

## Gotchas found while building this phase
These all happened for real on this machine (Windows 11, Electron 45.5, display scale 125%):

1. **Electron 45 changed the clipboard API.** `clipboard.readImage()`, `writeHTML()` and `availableFormats()` are gone. The main-process clipboard is now async and web-style: `await clipboard.write([new ClipboardItem({ 'text/plain': …, 'text/html': … })])`, and `clipboard.read()` returns items whose `getType()` gives you a `Blob`. Most tutorials online still show the old API. **Check `node_modules/electron/electron.d.ts`** when an API "doesn't exist".
2. **Windows at 125%/150% scaling changes window sizes by a few pixels.** Ask for 900×700 and you get 907×704. Even *moving* the window changes the size slightly. Save every value and the window grows a bit on each restart. Exercise 04 ignores changes under 16 px.
3. **`const fsApi = window.fsApi` crashes a classic script** ("Identifier has already been declared"), the same trap as in Phase 1. Name the local variable differently.
4. **Electron's binary downloads on first run, not during `npm install`.** The first `npm run …` takes a minute and prints "Downloading Electron binary...". Tools that launch `electron.exe` directly (test runners) fail until it has run once.
5. **The deep-link registration examples use `process.argv[1]`.** That breaks as soon as a flag comes first (`electron --inspect main.js`). Exercise 07 uses `__filename`.
6. **`'close'` handlers can't wait.** Always `preventDefault()` first, ask asynchronously, then call `close()` / `app.quit()` again with a flag set (exercises 02, 03 and the checkpoint).
7. **`showMessageBoxSync` freezes the main process.** Timers stop and IPC stops. Ticks aren't queued, they're skipped. Use the async versions.
8. **Inline `style="…"` attributes are blocked by our CSP** (`style-src 'self'`). Setting `element.style.x` from JS is fine.

## How this maps to your Angular project
| Exercise code | In the Angular + Electron app (see the checkpoint) |
|---|---|
| Menu/tray click → `webContents.send('menu:action')` | `webContents.send('menu:command', cmd)` with a **typed** `MenuCommand` union |
| `renderer.js` reacting to the push | `ElectronService.menuCommand$` (an Observable, re-entering `NgZone`) |
| State in the page (dirty, file name) | A root **service** (`DocumentService`), not a component, so commands work on any page |
| `renderer.js` → `send('doc:set-dirty')` | An Angular `effect()` that reports `dirty()` / `name()` to main |
| Browser has no menu/tray/disk | Fallbacks: file picker + Blob download (the app still works with `npm run web`) |

✅ **Phase 3 checkpoint:** *"Add a native menu, a tray icon, and saving a file to disk to your app."* → `10-checkpoint-angular`
