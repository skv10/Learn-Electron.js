# Phase 2: Integrating Angular with Electron (Practical)

A real Angular 22 app (made with `ng new`) running inside Electron, with the structure from the learning plan. Each of the 5 pages in the app is a lesson that shows one of the Angular-specific gotchas, and the `break:*` scripts let you cause each failure on purpose.

**How to work through it:** run the app → click through the lessons in order → read the files listed for each lesson → do the 🧪 TRY IT tasks at the bottom of each file.

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_2
npm install
```
npm 11 asks before running install scripts. This project already approves the ones it needs in `package.json` → `"allowScripts"`, which includes Electron's binary download. If Electron still fails to start ("Electron failed to install correctly"), run:
```powershell
npm rebuild electron
```

## The structure (as in the plan)
```
Phase_2/
├── src/                        ← the Angular app
│   ├── global.d.ts             ← declares window.electronAPI (gotcha #7)
│   ├── index.html              ← CSP + <base href>
│   ├── environments/           ← lets the pathrouting build turn hash off in Electron
│   └── app/
│       ├── core/electron.service.ts   ← the ONLY code that touches window.electronAPI
│       ├── core/routing-mode.ts       ← picks hash (Electron) or path (browser) routing at startup
│       └── pages/              ← one page per lesson
├── electron/
│   ├── main.ts                 ← main process (3 load modes)
│   ├── preload.ts              ← contextBridge, typed
│   ├── electron-api.ts         ← the shared TYPE contract (used by both sides)
│   └── tsconfig.json           ← Node/CommonJS target, outputs to dist-electron/
├── dist/                       ← ng build output        (generated)
├── dist-electron/              ← compiled main/preload   (generated)
├── angular.json                ← production: baseHref "", no critical-CSS inlining
└── package.json                ← "main": "dist-electron/main.js"
```

## How the pieces connect
```
 Angular component                ElectronService               preload.ts              main.ts
 ─────────────────                ───────────────               ──────────              ───────
 files.ts                         openFile()          window.electronAPI.openFile()     ipcMain.handle('file:open')
   this.electron.openFile() ───►  (browser fallback   ───►  ipcRenderer.invoke(   ───►  dialog + fs.readFile
                                   if not Electron)          'file:open')
                                                                                   ◄─── returns OpenedFile
 zone.ts                          clock$ Observable   ◄───  onClockTick(cb)       ◄───  webContents.send('clock:tick')
   clock$.subscribe(...)          + NgZone.run()            (unsubscribe fn)

                 all three sides are type-checked against  electron/electron-api.ts
```

## Run it: 4 ways, same code

| Command | What runs | Use it for |
|---|---|---|
| `npm start` | `ng serve` + Electron loading `http://localhost:4200` (via `concurrently` + `wait-on`) | **Daily development.** Live reload, DevTools opens automatically |
| `npm run prod` | `ng build`, then Electron loads `file://…/dist/…/index.html` | What a packaged app does (Phase 4) |
| `npm run prod:protocol` | Build with path routing; Electron serves it from `app://bundle/` | The custom-protocol alternative (gotcha #1, option B) |
| `npm run web` | Only `ng serve`, opened in your normal browser | Proving the app still works **without** Electron (gotcha #4) |

Notes:
- In `npm start`, closing the Electron window also stops `ng serve` (the `-k` flag on `concurrently`). Edit any Angular file while it runs and the window reloads by itself.
- Changes to `electron/*.ts` are **not** live. Stop `npm start` and run it again, because `main.ts` only compiles at start-up.
- Keys in every Electron window: **Ctrl+Shift+I** opens DevTools, **Ctrl+R** reloads.

## Lessons (in the app's side menu)

| # | Page | Plan gotcha | Read these files | Try |
|---|---|---|---|---|
| 1 | Where am I? | #6 dev workflow | `electron/main.ts` → `loadAngular()`, `package.json` scripts | Run all 4 modes and compare the table |
| 2 | Files | #4 web-compatible, #7 typed API | `electron-api.ts` → `preload.ts` → `global.d.ts` → `electron.service.ts` → `pages/files.ts` | Open a file in Electron, then in `npm run web` |
| 3 | Zone.js & IPC | #3 NgZone | `pages/zone.ts`, `electron.service.ts` (`clock$`) | Mode A freezes; B, C, D don't |
| 4 | Routing & baseHref | #1 routing, #2 baseHref | `pages/routing.ts`, `app.config.ts`, `angular.json`, `main.ts` → `registerAppProtocol()` | Open Detail 2, press Ctrl+R, in each build |
| 5 | file:// vs http:// | #5 backend, cookies, CORS | `pages/origin.ts` | "Run checks" in each mode |

### The "break it" builds
Each one causes a failure you'll otherwise meet in your real project. Run it, see the failure, then read the explanation below.

| Command | What you'll see | Why |
|---|---|---|
| `npm run break:basehref` | A **white screen**, with nothing in the terminal | `<base href="/">` under file:// means `file:///C:/`, so `main-XXXX.js` is requested from the root of the C: drive |
| `npm run break:hashreload` | The app works, but **Ctrl+R on a detail page fails** | `<base href="./">` + hash routing: see gotcha #2 below |
| `npm run break:routing` | The app works, but **Ctrl+R on a detail page fails** | Path routing under file://: the reload asks the disk for a file named `routing/detail/2` |

Run `npm run prod` afterwards to get the good build back.

## The gotchas, as found in this project

**1. Routing breaks under file://.** Two fixes, both included:
- **A. Hash routing** (`withHashLocation()` in `app.config.ts`, the default build). URLs look like `index.html#/files`. Simple and reliable.
  It's switched on **only in Electron**. `core/routing-mode.ts` checks for `window.electronAPI` (the preload has already run when Angular boots), so the same build gives:

  | Where | Routing | Example URL |
  |---|---|---|
  | Browser (`npm run web`, a deployed website) | path | `http://localhost:4200/routing/detail/2` |
  | Electron dev (`npm start`) | hash | `http://localhost:4200/#/routing/detail/2` |
  | Electron prod (`npm run prod`) | hash | `file:///…/index.html#/routing/detail/2` |
  | Electron + `pathrouting` build (`prod:protocol`, `break:routing`) | path | `app://bundle/routing/detail/2` |

  Routes, `routerLink` and `router.navigate()` are the same in every row. Only the URL format changes.
- **B. Custom protocol** (`protocol.handle('app', ...)` in `main.ts`, `npm run prod:protocol`). Keeps normal `/files` URLs. Main serves files from `dist/` and falls back to `index.html` for routes, like `try_files` in nginx. It also guards against `../` paths.

**2. baseHref.** `/` breaks assets under file://. The plan says to use `./`. That loads fine, but **this project found a trap**: with hash routing, Angular calls `history.pushState('#/files')`, and the browser resolves that relative URL against `<base href>`. With `./`, `#/files` becomes `…/browser/#/files`: `index.html` disappears from the URL, so a reload asks the disk for a folder and fails. `angular.json` therefore uses `"baseHref": ""`, which means "relative to this page". (`./index.html` also works.)

**3. Zone.js and IPC.** Callbacks from `webContents.send` arrive outside Angular's zone (the page shows `isInAngularZone() = false`). Fix: `NgZone.run()` once in the service (strategy D), or signals.
> ⚠ **Angular 22 changed the default change detection to OnPush.** With OnPush, `NgZone.run()` alone does **not** re-render a plain field; only signals, the `async` pipe or `markForCheck()` do. The Zone page and the root `App` are marked `ChangeDetectionStrategy.Eager` so they behave like an app written before v22. If your real project is on an older Angular version, strategies B and D are what you'll use. For new code, **put IPC data into signals**, which work with either strategy and in zoneless apps.

**4. Keep the app web-compatible.** Components never use `window.electronAPI`. They inject `ElectronService`, which checks `isElectron` and falls back (`<input type="file">` in place of a native dialog, `setInterval` in place of the IPC clock). `npm run web` proves it works.

**5. Backend calls.** The checks on lesson page 5, as measured in this project:

| Check | `npm start` (http) | `npm run prod` (file) | `npm run prod:protocol` (app) |
|---|---|---|---|
| `location.origin` | `http://localhost:4200` | `file://` (servers see `null`) | `app://bundle` |
| `http.get('/api/users')` goes to | `localhost:4200/api/users` | `file:///C:/api/users` ❌ | `app://bundle/api/users` ❌ |
| Cookies stored | ✅ | ❌ | ❌ |
| `HttpClient.get('config.json')` | ✅ | ✅ | ✅ |

Conclusion: in Electron, call your API at a **full `https://` URL taken from an environment file**, and don't rely on cookie sessions. Ask your backend team about CORS (which `Origin` they allow) and how OAuth redirects will work.

**6. Dev workflow.** `concurrently` runs two commands side by side. `wait-on http-get://localhost:4200` holds Electron back until `ng serve` is ready, so Electron doesn't load a page that isn't there yet. In dev mode, `main.ts` opens DevTools for you.

**7. Type the API.** `electron/electron-api.ts` is the one contract. `preload.ts` declares `const api: ElectronAPI`, and `src/global.d.ts` declares `window.electronAPI?: ElectronAPI`. Add a method to the contract and both sides fail to compile until they implement it. Because it's `import type`, the compiled preload still has only `require("electron")`, which keeps it sandbox-safe (check `dist-electron/preload.js`).

**Bonus gotcha: CSP vs Angular's critical-CSS inlining.** By default, `ng build` inlines critical CSS and loads the rest with a small **inline `<script>`**. The CSP from Phase 1 (`script-src 'self'`) blocks that script, so the full stylesheet never applies. `angular.json` sets `optimization.styles.inlineCritical: false`. Also note that Angular needs `style-src 'unsafe-inline'` for component styles.

## How this maps to your real project
1. Copy the `electron/` folder into your project, and change `DIST_DIR` in `main.ts` to your app's `dist/<name>/browser` folder.
2. Add the `package.json` bits: `"main"`, the scripts, and the `electron`, `concurrently`, `wait-on` devDependencies.
3. Add `src/global.d.ts` and an `ElectronService`, then move every Electron call behind it.
4. Production config in `angular.json`: `"baseHref": ""` and `inlineCritical: false`, plus `withHashLocation()` for Electron only (copy `core/routing-mode.ts`). Alternatively, use the `app://` protocol and keep path routing.
5. Add the CSP meta tag to `src/index.html`, then fix whatever it blocks.
6. Check the backend items from gotcha #5 with your team.

## ✅ Checkpoint
Your Angular app runs in an Electron window **in both dev mode and from a production build**. For this project:
- [ ] `npm start`: the app opens, DevTools is on the right, and editing `pages/home.ts` reloads the window
- [ ] `npm run prod`: same app from `file://`; Ctrl+R on Routing → Detail 2 brings you back to Detail 2
- [ ] `npm run web`: the app works in Chrome, and Files shows the browser fallback
- [ ] Zone page: you can explain why A freezes and why clicking "Do nothing" un-freezes it

Then do the same for **your real Angular app**, using the 6 steps above.

## Self-check: you're ready for Phase 3 when you can answer
1. Why does `package.json` `"main"` point at `dist-electron/` and not at `electron/main.ts`?
2. What are the 3 ways `main.ts` can load Angular, and when would you use each?
3. Why does the plan's `<base href="./">` still break reload with hash routing, and what fixes it?
4. Why is an IPC push callback outside Angular's zone, while an `invoke()` Promise is not a problem?
5. What changes for strategy B when a component is OnPush, and why do signals work in every case?
6. Why can `preload.ts` import `electron-api.ts`, when a sandboxed preload can't `require` your own files?
7. Your app calls `http.get('/api/orders')` and logs in with a session cookie. What breaks in Electron, and what would you change?

## Reference
The angular-electron boilerplate (https://github.com/maximegris/angular-electron) follows the same ideas at a bigger scale. Compare its `app/main.ts` with `electron/main.ts` here.
