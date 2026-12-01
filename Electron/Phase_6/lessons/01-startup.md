# Lesson 01: Startup time

**Goal:** know what happens between double-clicking the app and seeing the first screen, measure it, and remove the usual slowdowns: big `require`s at the top, work before the window, a window shown too early, and too much JavaScript on the first page.

## Run
```powershell
npm start                  # section 1 shows the startup marks
npm run start:slow         # the same app with 3 classic mistakes
npm run measure-startup    # 5 runs of each, medians
```

## The timeline (measured on this machine)
`performance.now()` in main = **milliseconds since the process started**. `main.js` records a mark at each step (`mark('…')`); section 1 of the app and `measure-startup` show them.

```
FAST  npm start  (median of 5 runs)              SLOW  npm run start:slow
   81  main.js starts running                     102  main.js starts running
   83  electron + own modules required            104  electron + own modules required
  131  app 'ready'                                 506  heavy-module required at startup   ❌ 1
  191  BrowserWindow created                       571  app 'ready'
  684  'ready-to-show' (first paint done)          870  initEverythingSync() took N ms      ❌ 2
  715  page: DOMContentLoaded                      947  BrowserWindow created               ❌ 3 (shown empty)
  716  'did-finish-load'                          1196  page: DOMContentLoaded
  719  deferred work started (after load)         1348  'did-finish-load'
                                                  1359  'ready-to-show' (first paint done)
First finished screen:  fast 684 ms  ·  slow 1359 ms
```
- **~80 ms before your first line runs.** That's Electron starting itself: you can't change it, but it's why "my main.js is tiny" doesn't mean "my app starts instantly".
- An earlier run of the same script gave **550 ms** for fast mode. Startup numbers are noisy (disk cache, antivirus, other apps). **Always take the median of several runs**, and compare runs made on the same machine.
- The order of `ready-to-show` and `did-finish-load` changes from run to run. Don't write code that depends on it (`main.js`'s `exitIfMeasuring()` waits for both).

## The three mistakes (and their fixes)
| ❌ Slow (`--slow-start`) | ✅ Fast (default) |
|---|---|
| **1. `require('./heavy-module')` at the top of main.js.** Every top-level `require` runs before the window can exist. Real examples: PDF/Excel libraries, big SDKs, all-locales date libraries, DB drivers | **Lazy require**: `getHeavy()` loads it the first time a button needs it. Click *Use the heavy module*: ~400 ms on first use, then 0 ms (Node caches modules) |
| **2. `initEverythingSync()` before `createWindow()`**: open the DB, read all settings, scan folders, warm caches… | **Defer** what the first screen doesn't need: `startBackgroundWork()` runs after `did-finish-load` (the metrics table starts there) |
| **3. `show: true`**: the user sees an empty window for half a second, then watches it fill in | **`show: false` + `ready-to-show`** (and `backgroundColor` = the page's colour, so there's no white flash) |

Fix 3 doesn't make startup *faster*, it makes it *look* finished: one clean appearance instead of a blank box. Users judge "fast" by that.

## Lazy loading in Angular (the checkpoint)
Same idea in the renderer: code the first screen doesn't need shouldn't be in `main.js`. `checkpoint-angular/src/app/app.routes.ts` now uses `loadComponent: () => import('./pages/editor').then(m => m.EditorPage)`.

| `ng build` | Initial total (raw) | Lazy chunks |
|---|---|---|
| Before (all pages imported) | **319.28 kB** | none |
| After (`loadComponent`) | **304.46 kB** | 6 pages, 2–5 kB each |

Only −15 kB (5%): Angular itself is most of the bundle, and these pages are small. **That's an honest result.** In Electron the files come from a local disk, so lazy loading saves parse/compile time, not download time. It's worth it for big pages (charts, editors, PDF viewers) and grows with the app. The E2E test proves the editor's chunk is loaded on the first visit, not at startup (lesson 06).

## Other startup wins (not measured here)
- **Fewer, bigger files**: Phase 4's ASAR already turns thousands of small `node_modules` files into one.
- **Bundle main.js** (esbuild/Vite) when it has many dependencies: one file to load instead of hundreds of `require`s.
- **V8 snapshots / code cache**: advanced, rarely worth it.
- **Don't block `ready`**: `app.whenReady()` waits for Electron, not for you. Work before it delays everything.

## Measure in production too
The checkpoint logs `first screen after N ms` on every start (`main.ts`, `ready-to-show`). With Phase 5's logging, a user's `main.log` tells you how fast the app starts on **their** machine. An E2E test turns it into a budget: fail when the first screen takes more than 3 s.

## 🧪 TRY IT
1. `npm run measure-startup -- 10`. How much do the medians move between two runs? That's your noise floor: a "speed-up" smaller than that isn't real.
2. In `main.js`, move `require('./jobs/primes')` from the top into the `job:run` handler. Measure. Does it help? (It's small. **Measure before you optimise.**)
3. Make the fast mode slow in a new way: `fs.readFileSync` a 50 MB file before `createWindow()`. Where does it show up in the marks?
4. In the checkpoint, make the *home* page lazy too… it already is. Which chunk is loaded at startup, and why can't the first route be "free"?
