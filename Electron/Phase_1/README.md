# Phase 1: Electron Core Concepts (Practical)

Five small Electron apps, from a bare window to a working file editor. Plain HTML/JS, with no Angular yet, so you can see Electron on its own.

**For each exercise:** run it → use the window → watch the **terminal** (main process logs) → read `main.js`, `preload.js`, `renderer.js` in that order → do the 🧪 TRY IT tasks at the bottom of `main.js`.

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_1
npm install      # downloads Electron (~100 MB, first time only)
```
If the install stops with *"Electron failed to install correctly"* (usually a network drop), run:
```powershell
Remove-Item -Recurse -Force node_modules\electron; npm install
```

## The big picture
```
 ┌───────────────────────┐   ipcRenderer.invoke('x') ──►  ┌──────────────────────────┐
 │ RENDERER (per window) │                                │ MAIN (one per app)       │
 │  index.html           │   ◄── return value / error     │  main.js                 │
 │  renderer.js          │                                │  - app lifecycle         │
 │  = your Angular app   │   ◄── webContents.send('y')    │  - BrowserWindow         │
 │  no Node, no require  │                                │  - fs, dialog, shell...  │
 └──────────▲────────────┘                                └──────────────────────────┘
            │ window.api (contextBridge)
 ┌──────────┴────────────┐
 │ PRELOAD  preload.js   │  runs before the page, in an isolated world;
 │                       │  exposes ONLY specific functions
 └───────────────────────┘
```

## Exercises

| # | Folder | Run | You learn |
|---|---|---|---|
| 1 | `01-hello-window` | `npm run hello` | App lifecycle events (in order), `BrowserWindow` options, `ready-to-show`, quit behaviour |
| 2 | `02-process-model` | `npm run process` | 1 main + N renderers (compare PIDs), what a preload is, why the page has no `require` |
| 3 | `03-ipc-patterns` | `npm run ipc` | All 3 IPC patterns, error propagation, subscribe/unsubscribe to pushes |
| 4 | `04-security` | `npm run security` | 8 security rules, shown by clicking "attack" buttons that all get blocked |
| ✅ | `05-checkpoint-file-viewer` | `npm run checkpoint` | **Checkpoint:** native open/save dialogs, read and edit a file, unsaved-changes warning |

Useful keys in every window: **Ctrl+Shift+I** opens DevTools (the renderer's console), **Ctrl+R** reloads the page.

## IPC cheat sheet (exercise 03)

| Pattern | Renderer (via preload) | Main | Use for |
|---|---|---|---|
| 1. Request → reply | `ipcRenderer.invoke('ch', args)` returns a Promise | `ipcMain.handle('ch', (e, args) => result)` | Reading files, querying data, anything with a result (**about 90% of cases**) |
| 2. One-way | `ipcRenderer.send('ch', args)` | `ipcMain.on('ch', (e, args) => {})` | Logging, "minimise window", fire-and-forget |
| 3. Push from main | `ipcRenderer.on('ch', cb)`, removed with `removeListener` | `win.webContents.send('ch', data)` | Progress, menu clicks, file-changed events |

Errors thrown in `ipcMain.handle` reject the renderer's Promise, with a prefix: `Error invoking remote method 'ch': Error: <your message>`.

## Security rules (exercise 04)
1. Keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
2. Check **who** sent an IPC message (`event.senderFrame.url`).
3. Check **what** was sent: types, lengths, and paths that must stay inside one folder.
4. Allowlist URLs before calling `shell.openExternal`.
5. Block `will-navigate` and `window.open` (`setWindowOpenHandler`).
6. Deny permission requests you don't need.
7. Add a Content-Security-Policy to every page (no inline scripts, no `eval`).
8. Keep Electron up to date.

Also: **never expose `ipcRenderer` itself** through `contextBridge`, only specific functions.

## Gotchas you'll meet here (and again with Angular)
- **`const api = window.api` crashes a classic script** ("Identifier 'api' has already been declared"). See the comment in `03-ipc-patterns/renderer.js`. Angular components don't have this problem, because their variables aren't global.
- **Renderer `console.log` goes to DevTools, not the terminal.** Exercise 02 shows how to forward it to the terminal.
- **A sandboxed preload can't `require` your own files or Node modules.** Keep it as one small file, or bundle it.
- **Don't pass the raw `event` from `ipcRenderer.on` to the page**: it contains `event.sender`. See the `subscribe()` helper in `03-ipc-patterns/preload.js`.

## How this maps to your Angular project (Phase 2)
| Phase 1 file | In the Angular + Electron project |
|---|---|
| `main.js` | `electron/main.ts`, loading `http://localhost:4200` (dev) or `dist/<app>/browser/index.html` (prod) |
| `preload.js` | `electron/preload.ts`, the same `contextBridge.exposeInMainWorld('api', {...})` |
| `renderer.js` calling `window.api.x()` | An Angular `ElectronService` wrapping `window.api`, injected into components |
| `subscribe()` returning unsubscribe | An RxJS `Observable` whose teardown calls unsubscribe (remember Phase 0) |
| `<meta>` CSP | The CSP meta tag in Angular's `src/index.html` |

## ✅ Self-check: you're ready for Phase 2 when you can answer
1. Which process can use `fs`? Which one renders HTML? How many of each exist?
2. Why can't the page call `require('fs')`, and what would happen if it could?
3. What's the difference between `invoke`/`handle` and `send`/`on`?
4. How does main push data to a window, and how does the page stop listening?
5. Why does the file viewer let main choose the file path instead of the renderer?
6. Name 4 of the 8 security rules.
