# Learning Plan: Converting an Angular App to Electron

The plan has 7 phases. If you already know Angular, expect about 4–6 weeks at a steady pace. Each phase ends with a small checkpoint that proves you've got it.

---

## Phase 0: Prerequisites (3–5 days)

Electron runs on **Node.js**, so you need to be comfortable outside the browser as well as inside it.

| Topic | What to learn |
|---|---|
| **Node.js basics** | `fs`, `path`, `os`, `child_process`, CommonJS vs ES modules, `process.env`, `__dirname` |
| **npm/package.json** | `scripts`, `dependencies` vs `devDependencies` (this matters for packaging), `main` field |
| **TypeScript config** | Separate `tsconfig` files for different targets (browser vs Node) |
| **Angular build system** | `angular.json`, `ng build` output (`dist/<app>/browser` in Angular 17+), `baseHref`, environments, the `application` builder |
| **Async patterns** | Promises and async/await, plus RxJS for wrapping IPC calls later |

✅ **Checkpoint:** Write a Node script that reads a folder and writes a JSON summary to a file.

---

## Phase 1: Electron Core Concepts (1 week, the most important phase)

### 1. Process model (learn this first)
```
┌──────────────────────┐      IPC       ┌─────────────────────────┐
│   MAIN process       │ ◄────────────► │  RENDERER process       │
│  (Node.js, 1 only)   │                │  (Chromium = your       │
│  - windows, menus    │                │   Angular app)          │
│  - file system, OS   │                │  - no direct Node access│
└──────────────────────┘                └─────────────────────────┘
                        ▲
                        │ PRELOAD script (bridge, runs before Angular)
                        │ exposes a safe API via contextBridge
```

- **Main process:** `app` lifecycle events (`ready`, `window-all-closed`, `activate`) and `BrowserWindow`.
- **Renderer:** your Angular app, running like it does in Chrome.
- **Preload script:** the only safe bridge between the two.

### 2. IPC (Inter-Process Communication)
- `ipcRenderer.invoke` ↔ `ipcMain.handle`: request/response. Use this about 90% of the time.
- `ipcRenderer.send` / `ipcMain.on`: one-way messages.
- `webContents.send`: pushes from main to renderer (progress updates, menu clicks).
- `contextBridge.exposeInMainWorld`: exposes a typed API to the renderer.

### 3. Security (don't skip this)
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`: keep the defaults.
- Never expose the raw `ipcRenderer` to the renderer. Expose specific functions only.
- Content Security Policy, validating IPC inputs, and `shell.openExternal` risks.
- Read the official **Electron Security Checklist**: https://www.electronjs.org/docs/latest/tutorial/security

✅ **Checkpoint:** Build a plain HTML Electron app (no Angular) with a button that opens a native file dialog and shows the file's contents.

---

## Phase 2: Integrating Angular with Electron (1 week)

This is where your actual project work starts.

### Minimal structure
```
project/
├── src/                  ← existing Angular app (unchanged mostly)
├── electron/
│   ├── main.ts           ← main process
│   ├── preload.ts        ← bridge
│   └── tsconfig.json     ← targets Node/CommonJS
├── angular.json
└── package.json          ← "main": "dist-electron/main.js"
```

### Key snippets to understand
```ts
// electron/main.ts
const win = new BrowserWindow({
  width: 1280, height: 800,
  webPreferences: { preload: path.join(__dirname, 'preload.js') }
});
if (isDev) win.loadURL('http://localhost:4200');            // ng serve
else       win.loadFile(path.join(__dirname, '../dist/app/browser/index.html'));

ipcMain.handle('file:read', async (_e, p: string) => fs.promises.readFile(p, 'utf-8'));
```
```ts
// electron/preload.ts
contextBridge.exposeInMainWorld('electronAPI', {
  readFile: (p: string) => ipcRenderer.invoke('file:read', p),
});
```
```ts
// Angular: electron.service.ts
@Injectable({ providedIn: 'root' })
export class ElectronService {
  get isElectron() { return !!(window as any).electronAPI; }
  readFile(p: string) { return (window as any).electronAPI.readFile(p); }
}
```

### Angular-specific gotchas (where most people get stuck)
1. **Routing breaks under `file://`.** Use `withHashLocation()` (`HashLocationStrategy`) or register a custom protocol (`protocol.handle`).
2. **`baseHref`** must be `./` (or hash routing) when loading from a file.
3. **Zone.js and IPC.** Callbacks from `webContents.send` run outside Angular's zone, so the UI won't update. Wrap them in `NgZone.run()`, or use signals.
4. **Keep the app web-compatible.** Put all Electron calls behind `ElectronService` with an `isElectron` check, so the same codebase still runs in a browser.
5. **Backend API calls:** CORS, cookies and auth behave differently under `file://`. Check how your app authenticates (OAuth redirects in particular).
6. **Dev workflow:** use `concurrently` + `wait-on` to run `ng serve` and Electron together. Learn how DevTools works in Electron.
7. **Type the API:** add a `global.d.ts` that declares `window.electronAPI`.

✅ **Checkpoint:** Your existing Angular app runs inside an Electron window, in both dev mode and from a production build.

📌 **Reference:** Study the angular-electron boilerplate (https://github.com/maximegris/angular-electron) to see how a complete setup fits together, even if you don't use it directly.

---

## Phase 3: Desktop Features (1 week)

Learn the features your project actually needs. Ask your team which ones apply.

- **Native UI:** `Menu` (app and context menus), `Tray`, `Notification`, `dialog` (open/save/message boxes)
- **Window management:** multiple windows, frameless windows, saving window size and position
- **File system:** reading and writing local files, `app.getPath('userData')`
- **Local storage:** `electron-store` for settings; SQLite (`better-sqlite3`) for offline data
- **OS integration:** `shell` (open links externally), clipboard, global shortcuts, deep links, single-instance lock
- **Printing / PDF:** `webContents.print()`, `printToPDF()`
- **Offline support:** if the app depends on a backend, decide what happens when there's no connection

✅ **Checkpoint:** Add a native menu, a tray icon, and saving a file to disk to your app.

---

## Phase 4: Packaging & Distribution (4–5 days)

| Topic | Notes |
|---|---|
| **Tool choice** | **electron-builder** (most popular, flexible) or **Electron Forge** (officially maintained). Pick one. |
| **Installers** | Windows: NSIS / MSI; macOS: DMG; Linux: AppImage / deb |
| **ASAR archives** | How your code gets bundled; `extraResources` for files that must stay outside the archive |
| **Native modules** | `@electron/rebuild` for modules like sqlite |
| **App icons and metadata** | `.ico`, `.icns`, app ID, version |
| **Code signing** | Windows certificate; macOS notarization. Unsigned apps trigger SmartScreen and Gatekeeper warnings. |
| **Auto-update** | `electron-updater` with GitHub Releases or your own server |

✅ **Checkpoint:** Produce a Windows `.exe` installer, install it on a clean machine, and confirm it works.

---

## Phase 5: Debugging, Testing & Quality (3–4 days)

- **Debugging the main process:** VS Code `launch.json` with the `--inspect` flag
- **Renderer:** Chrome DevTools, the same as in a browser
- **Unit tests:** your existing Angular tests still work; mock `ElectronService`
- **E2E:** **Playwright** has built-in Electron support (`_electron.launch()`)
- **Logging:** `electron-log` for main-process logs in production
- **Crash reporting:** `crashReporter`, or Sentry's Electron SDK

---

## Phase 6: Production Hardening & CI (ongoing)

- **Performance:** startup time, lazy loading, avoiding blocking work in the main process (use `utilityProcess` or worker threads for heavy tasks)
- **Memory:** clean up windows and listeners
- **CI/CD:** GitHub Actions that build the installer for each OS (macOS builds need a macOS runner)
- **Updates:** upgrade Electron regularly. Each major version brings Chromium security fixes.

---

## Suggested Timeline

| Week | Focus |
|---|---|
| 1 | Phase 0 + start of Phase 1 |
| 2 | Phase 1 (process model, IPC, security) and the standalone demo app |
| 3 | Phase 2: run your Angular project inside Electron |
| 4 | Phase 3: desktop features your project needs |
| 5 | Phases 4 + 5: packaging, installers, testing |
| 6 | Phase 6: signing, auto-update, CI |

## Best Resources
1. **Official docs:** https://www.electronjs.org/docs/latest (read *Process Model*, *IPC*, *Context Isolation* and *Security* first)
2. **Electron Fiddle:** a desktop app for quickly experimenting with Electron APIs
3. **electron-builder docs:** https://www.electron.build
4. **angular-electron boilerplate:** a reference architecture

## Questions to Ask Your Team Early
- Which OSes do you need to support (Windows only, or Mac and Linux too)?
- Does the app need offline mode or local file access, or is it just a web wrapper?
- How does authentication work (OAuth redirects need special handling)?
- Do you need auto-updates and code signing certificates?
- Will the same codebase still ship as a web app? This affects how strictly you isolate the Electron code.
