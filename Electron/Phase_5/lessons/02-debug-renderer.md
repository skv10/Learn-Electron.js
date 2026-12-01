# Lesson 02: Debugging the renderer

**Goal:** use Chrome DevTools on your Electron page exactly like on a website, plus the Electron-specific bits: two worlds (page and preload), attaching from VS Code, and IPC you can't see in the Network tab.

## Run
```powershell
npm start                 # then Ctrl+Shift+I (or View → Toggle Developer Tools)
npm start -- --devtools   # opens DevTools detached, at startup
npm run debug:renderer    # --remote-debugging-port=9223, to attach VS Code or Chrome
```

## The renderer IS Chromium
Everything you know from Chrome works: **Elements**, **Console**, **Sources** (breakpoints, `debugger;`), **Network** (for real HTTP requests), **Performance**, **Memory**, **Application** (localStorage, IndexedDB, cookies). The Angular checkpoint even opens DevTools for you in dev mode (`openDevTools({ mode: 'right' })` in `main.ts`).

Three ways in:
| How | When |
|---|---|
| `Ctrl+Shift+I` / View menu | The default menu has *Toggle Developer Tools*. **Your own** menu needs `{ role: 'toggleDevTools' }` (the Angular checkpoint has it under View) |
| `win.webContents.openDevTools({ mode: 'detach' })` | From main. Bug Lab does it with `--devtools` or `BUG_LAB_DEVTOOLS=1` |
| `--remote-debugging-port=9223` | Debug from **outside**: VS Code, or Chrome at `chrome://inspect` → Configure → add `localhost:9223`. `http://127.0.0.1:9223/json/list` lists the pages: `[{ type: 'page', title: 'Bug Lab', url: 'file:///…/bug-lab/index.html' }]` |

## Electron-specific things you'll see
**Two JavaScript worlds.** With `contextIsolation: true` the preload runs in its own world. In the Console, the dropdown at the top-left says **top**: that's the page. Switch it to **Electron Isolated Context** to run code where the preload lives (there you'll find `require`, which the page doesn't have). Breakpoints in `preload.js` work in Sources → (search with Ctrl+P).

**Two preloads in one page.** `window.bugLab` comes from `preload.js`. `window.__electronLog` comes from **electron-log's** preload, which `log.initialize()` registers for every session (lesson 05). Type both in the Console.

**IPC is invisible to the Network tab.** `ipcRenderer.invoke` isn't HTTP. To watch it: a breakpoint in the preload, a logpoint, or log in main's handler. (`handle()` in `main.js` logs every failing IPC call with its full stack.)

**Main's errors don't show up here.** A crash in an `ipcMain.handle` arrives as a rejected promise with a **short** message: `Error invoking remote method 'x': Error: …`. The stack trace is in **main's** output and in `main.log`.

## VS Code for the renderer
`"type": "chrome", "request": "attach", "port": 9223` (config **"Bug Lab: renderer"**). Use the compound **"Bug Lab: main + renderer"** to get both debuggers in one session: one call stack panel per process, breakpoints in `main.js` and `renderer.js` at the same time. Great for following one IPC call from the click to the handler and back.

For Angular (`checkpoint-angular`), source maps let you break in `src/**/*.ts`. Dev mode (`ng serve`) has them, production builds don't. So: `npm run serve` in `checkpoint-angular`, then the compound **"Desk: main + renderer (dev server)"**.

## Find BUG 3 and BUG 4 (both in `bug-lab/renderer.js`)
**BUG 4: "Loading app info…" forever.** Open DevTools → Console. There's a red error. Click the `renderer.js:NN` link next to it.
<details><summary>Answer</summary>

`Uncaught (in promise) TypeError: Cannot read properties of undefined (reading 'split')`. The page reads `info.electronVersion`, but main sends `info.versions.electron`. The two sides disagree about the shape of the data, and nothing checked it. Fix: `info.versions.electron.split('.')`.

The **real** fix is the one from Phase 2: a typed contract (`electron-api.ts`) used by both sides, so this is a **compile error**. Plain JS can't do that, which is one more reason the Angular app uses TypeScript for main and preload too.

Also look at `main.log` (lesson 05): this error is in there, because `renderer.js` sends `unhandledrejection` events to the log. Your users' DevTools are closed, but you'd still see it.
</details>

**BUG 3: the clock.** Click Start, Stop, Start. The counter now goes up by **2** per tick. Start/Stop/Start again: by 3.
Hints: Sources → `renderer.js` → breakpoint inside the `onTick` callback. How many times does it stop per tick? Or put a breakpoint inside `subscribe()` in `preload.js`.
<details><summary>Answer</summary>

Every click on Start calls `window.bugLab.onTick(...)`, which adds **another** `ipcRenderer.on('clock:tick')` listener, and nothing ever removes the old ones. `onTick` returns an unsubscribe function; the page throws it away. Fix:
```js
let stopListening = null;
$('clockStart').addEventListener('click', () => {
  stopListening?.();                       // remove the previous listener first
  stopListening = window.bugLab.onTick(...);
  ...
});
// and in Stop: stopListening?.(); stopListening = null;
```
This is the same leak as subscribing in Angular without unsubscribing, and the same reason Phase 2's `ElectronService` returns the unsubscribe function as an Observable's teardown. In a real app it leaks memory and slows down little by little. Hard to see, easy to test (see `BUG 3` in the E2E tests).
</details>

## Performance & memory, quickly
- **Performance** tab → record → click around → stop. Long yellow bars = JavaScript blocking the page. (Main-process work never appears here. For main, use Memory/Profiler through `chrome://inspect`, lesson 01.)
- **Memory** tab → Heap snapshot, click Start/Stop 20×, second snapshot, **Comparison** view. A growing count of closures or listeners is a leak like BUG 3.
- `--enable-logging` on the command line prints Chromium's own log (GPU, network, sandbox warnings) to the terminal: `npx electron . --enable-logging`.

## 🧪 TRY IT
1. Console (top): `bugLab.summarize('a  b')`. You just called main over IPC from the console. Now `await bugLab.getInfo()`: what's really in there? That's how you'd have found BUG 4 without a breakpoint.
2. Switch the console to **Electron Isolated Context** and run `require('electron').ipcRenderer`. Why does this work here, but not in **top**?
3. Add `debugger;` as the first line of the Count click handler, reload with **Ctrl+R** (DevTools open), click Count. Then try it with DevTools **closed**: nothing happens. `debugger;` only stops when a debugger is attached.
