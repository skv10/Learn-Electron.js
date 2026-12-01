# Lesson 03: Memory: clean up windows and listeners

**Goal:** recognise the three classic main-process leaks (references, listeners, timers), see what they do, clean them up, and **test** for leaks, including the Zone.js trap that hides them from DevTools.

## Run
```powershell
npm run start:gc     # with --js-flags=--expose-gc, so "Force GC" works
                     # section 3: "Open + close 10 (leaky)", then "(clean)", watch the table
npm run test:e2e
```

## Same windows, two ways of writing the code
Each button opens 10 small windows and closes them again. After **one** click on *leaky*, measured:

| | after *leaky* ×10 | after *clean* ×10 |
|---|---|---|
| Open windows (`BrowserWindow.getAllWindows()`) | 1 | 1 |
| Window objects still referenced by main | **10** (all destroyed) | 0 |
| `ipcMain` listeners on `child:hello` | **10** | 0 (one shared listener on another channel) |
| Timers still running | **10** | 0 |
| "Object has been destroyed" errors | **13 → 38 → 54…** (10 more every second) | 0 |
| Node warnings after a 2nd *leaky* click | `MaxListenersExceededWarning: Possible EventEmitter memory leak detected. 11 child:hello listeners added` | none |

Notice that **`getAllWindows()` says everything is fine**: closed windows aren't in it, even when your code still holds them. You have to look at your own references.

## The three leaks (`openLeakyWindow()` in `main.js`)
```js
leak.windows.push(child);                                     // ❌ 1. a reference that outlives the window
ipcMain.on('child:hello', (event) => { … child … });          // ❌ 2. a GLOBAL listener per window, never removed
setInterval(() => child.webContents.send('child:tick'), 1000); // ❌ 3. a timer nobody clears
```
1. **References.** A closed `BrowserWindow` is a dead object (`isDestroyed() === true`), but as long as an array, Map or closure holds it, it can't be garbage-collected, and neither can everything it references.
2. **Listeners on long-lived objects.** `ipcMain`, `app`, `screen`, `nativeTheme`, `powerMonitor` live as long as the app. A listener added per window and never removed keeps the window (via the closure) alive forever, and runs once per dead window on every event. Node warns at 11 listeners for the same event: **treat `MaxListenersExceededWarning` as a bug report**, never raise the limit to silence it.
3. **Timers and callbacks that touch a closed window** throw `TypeError: Object has been destroyed`. In the Bug Lab they'd be uncaught exceptions; here `main.js` counts them.

## The clean version (`openCleanWindow()`)
```js
const timer = setInterval(() => { if (!child.isDestroyed()) child.webContents.send(…); }, 1000);
child.once('closed', () => clearInterval(timer));     // ✅ undo everything in 'closed'
// ✅ ONE listener for all windows, registered once, finds the window from the event:
ipcMain.on('child:hello-clean', (event) => BrowserWindow.fromWebContents(event.sender)?.setTitle('hello'));
```
Rules of thumb:
- **Everything you start for a window, stop in its `'closed'` handler**: timers, `ipcMain`/`app` listeners, file watchers, child processes, subscriptions.
- Prefer **one global handler that uses `event.sender`** over one handler per window.
- Before using a window or webContents later (in a timer, an async callback, after an `await`): **`if (win.isDestroyed()) return;`**
- Don't keep your own list of windows unless you remove entries in `'closed'`. `BrowserWindow.getAllWindows()` / `fromWebContents()` / `fromId()` usually do the job.

## The renderer side
Phase 5's BUG 3 was the same leak in the page: `onTick()` added a listener on every *Start* and threw away the unsubscribe function. In Angular: every `subscribe()` needs an `unsubscribe` (or `takeUntilDestroyed()`, or the `async` pipe), and every listener on `window`/`document` needs a `removeEventListener` in `ngOnDestroy`.

## Testing for leaks (the checkpoint's `e2e/phase6.e2e.mjs`)
The trick: **do the same thing many times, force a garbage collection, compare.** A leak grows with the number of repetitions; noise doesn't.
```js
const cdp = await page.context().newCDPSession(page);   // Chrome DevTools Protocol
await tour(2);  const before = await measure();          // warm up first (lazy chunks, caches)
await tour(10); const later  = await measure();          // 60 page changes
// measure(): HeapProfiler.collectGarbage, Memory.getDOMCounters, Runtime.getHeapUsage, + Zone's listeners
```
Real result for Angular Desk: `nodes 176 → 176`, `jsEventListeners 23 → 23`, window/document listeners `4 → 4`, heap `4.96 → 5.46 MB`.

### The Zone.js trap (found while writing that test)
To check the test, a leak was added on purpose: `document.addEventListener('keydown', …)` in the home page, never removed. The test **still passed**. `getEventListeners(document).keydown.length` said **1** after 6 visits. Why: **Zone.js patches `addEventListener`.** It registers *one* native listener per event type and keeps the real listeners in its own list, so DevTools' listener counts and `Memory.getDOMCounters()` can't see the leak. Zone's list lives on the target: `document.__zone_symbol__keydownfalse` went **1 → 6**. The test now counts those for `window` and `document`, and catches the leak: *"window/document listeners 8 → 18"*. (Zoneless Angular apps don't have this problem.)

## Finding a leak by hand
- **Main**: `npm run start:gc`, `chrome://inspect` (Phase 5 lesson 01) → Memory → heap snapshot, click *leaky* a few times, second snapshot, **Comparison**, look for `BrowserWindow`/`WebContents` objects and closures that only grow.
- **Renderer**: DevTools → Memory → the same, or Performance → *Memory* checkbox while repeating an action.
- **Whole app**: `app.getAppMetrics()` (section 4) or Task Manager. Memory that only goes up while you repeat the same action is suspicious.

## 🧪 TRY IT
1. Click *leaky* twice and look at the terminal (`npm run start:gc`): the `MaxListenersExceededWarning` appears there too. Click **Force GC**: does "Main process JS heap" go down? Why not much?
2. Fix `openLeakyWindow()` with a `child.once('closed', …)` that undoes all three leaks. Run the E2E tests: which tests now fail, and what should they say instead?
3. In the checkpoint, add `this.electron.clock$.subscribe(…)` to the home page without unsubscribing. Does `npm run e2e` catch it? (Hint: the listener is in the **preload's** world, where neither DevTools counters nor Zone see it. How could main count `clock:tick` subscribers?)
