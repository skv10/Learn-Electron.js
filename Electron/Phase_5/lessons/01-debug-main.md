# Lesson 01: Debugging the main process

**Goal:** stop on a line of `main.js`, look at the variables, and step through the code: in VS Code, in Chrome, and by hand, so you know what the tools actually do.

## Run
```powershell
npm run inspect-demo   # a script that IS a debugger: watch it find BUG 1
npm run debug          # Bug Lab with --inspect=9229, then attach (see below)
npm run debug:brk      # same, but main pauses before its first line
```

## Why `console.log` isn't enough
The main process has no DevTools window. You *can* `console.log` (it prints to the terminal that started Electron), but for "why is this number wrong?" you want to **pause** and look. Main is a Node.js process, so you debug it like Node: start it with an **inspector** and attach a debugger.

| Flag | What happens |
|---|---|
| `--inspect=9229` | Main runs normally, with a debugger port open. Attach any time |
| `--inspect-brk=9229` | Main **pauses before line 1** until a debugger attaches. Needed for startup bugs (code that runs before you could attach) |
| `--inspect=0` | Random free port. That's what Playwright uses (lesson 04) |

Electron prints `Debugger listening on ws://127.0.0.1:9229/<uuid>` on stderr, and the Bug Lab shows "🔍 inspector on" in its header (`inspector.url()` in `main.js`).

## What a debugger does: `npm run inspect-demo`
`scripts/inspect-demo.mjs` is a ~150-line debugger. It:
1. starts `electron --inspect-brk=9230 .`
2. reads the `ws://` URL from stderr
3. connects with a WebSocket and speaks the **Chrome DevTools Protocol** (CDP): JSON messages like `{"id":3,"method":"Debugger.setBreakpointByUrl","params":{…}}`
4. sets a breakpoint on `lib/stats.js:20`, resumes, and waits for `Debugger.paused`
5. reads the local variables and steps over 2 lines

Real output:
```
⑤ PAUSED in summarize() at stats.js:20  (reason: other)
   text    =   Debugging   is fun
   chars   = 21
   lines   = 1
   F10 → line 21: pieces = ["","","Debugging","","","is","fun",""]
   F10 → line 22: words  = 8   ← 3 real words, see BUG 1?
```
VS Code, `chrome://inspect` and WebStorm send **these same messages** when you press F9, F10 and F5. Nothing more magic than that.

## Option A: VS Code (the everyday way)
1. **File → Open Folder… → `Phase_5`** (`.vscode/launch.json` must be in the folder you open).
2. Open `bug-lab/lib/stats.js`, click left of line 20 → red dot (**F9**).
3. Run and Debug (**Ctrl+Shift+D**) → **"Bug Lab: main"** → **F5**. VS Code starts Electron with an inspector for you.
4. In the app, click **Count words**. VS Code stops on line 20.
5. **F10** (step over), **F11** (step into), **Shift+F11** (step out), **F5** (continue). Look at VARIABLES, add `pieces` to WATCH, hover over variables.

Other configurations in `launch.json`:
| Configuration | Use |
|---|---|
| Bug Lab: main | Start + debug main (shown above) |
| Bug Lab: main + renderer | **Both** debuggers at once (lesson 02): breakpoints in `main.js` *and* `renderer.js` |
| Attach to main on port 9229 | The app is already running with `npm run debug` |
| Debug the current unit test file | F5 on an open `tests/unit/*.test.mjs` (lesson 03) |
| Desk: … | The Angular checkpoint: TypeScript breakpoints via source maps (see below) |

## Option B: Chrome's `chrome://inspect` (no VS Code needed)
1. `npm run debug`
2. In Chrome or Edge, open `chrome://inspect` (`edge://inspect`). Port 9229 is in the default list → under **Remote Target** you'll see `bug-lab/main.js` → **inspect**.
3. A DevTools window for **main** opens: Sources (Ctrl+P → `stats.js`), Console (it runs *in main*: try `process.versions` or `require('electron').app.getPath('userData')`), Memory (heap snapshots of main).

## Logpoints: console.log without editing code
In VS Code, right-click the gutter → **Add Logpoint…** → `pieces={pieces}`. The message prints every time that line runs, with no pause and no code change. Perfect for loops and timers, where a breakpoint would stop you 100 times.

## Find BUG 1 and BUG 2
Both are in `bug-lab/lib/`. Both answers in section 1 of the app are wrong.

**BUG 1: Count words.** Breakpoint on `stats.js:20`, click Count, step over, look at `pieces`.
<details><summary>Answer</summary>

`text.split(' ')` splits on **each single space**: two spaces give an empty string between them, and a newline isn't a space at all. Fix:
```js
const words = text.split(/\s+/).filter(Boolean).length; // any whitespace, drop empty pieces
```
</details>

**BUG 2: Measure folder** says `0 files · 0 bytes`. Put a breakpoint on `return { bytes, files };` **and** one on `bytes += stat.size;`. Which one is hit first?
<details><summary>Answer</summary>

The `return` is hit first. `entries.forEach(async …)` starts one async function per entry and **doesn't wait for any of them**: `forEach` ignores the promises it gets back. So the function returns `{0, 0}`, and only afterwards do the `stat` calls finish and add to variables nobody reads any more. Fix:
```js
for (const entry of entries) {   // a for…of loop with await waits for each one
  ...
}
// or, in parallel: await Promise.all(entries.map(async (entry) => { ... }));
```
The unit test runner even warns about it (lesson 03): *"generated asynchronous activity after the test ended"*.
</details>

When you've fixed them, the `todo` tests in `npm test` and `npm run test:e2e` pass. Delete their `{ todo: … }` so they guard against the bugs coming back.

## TypeScript main (the Angular checkpoint)
Electron runs the compiled `dist-electron/main.js`, but you want to break on `electron/main.ts`. That works when:
- `electron/tsconfig.json` has `"sourceMap": true` (it does: tsc writes `main.js.map` next to `main.js`)
- the launch config has `"outFiles": ["…/dist-electron/**/*.js"]`, so VS Code knows where to look for those maps

`cd checkpoint-angular; npm run build`, then F5 on **"Desk: main (production build)"**, and breakpoints in `electron/main.ts` turn solid red. (Phase 4's `electron-builder.yml` drops `*.map` files from the installer. That's right for shipping, but it means no TS breakpoints in the installed app.)

## The installed app can't be debugged like this (and that's on purpose)
The Phase 4 fuse `enableNodeCliInspectArguments: false` makes the packaged exe **ignore `--inspect`**. Otherwise anyone could start your installed app with `--inspect` and run code inside it. Debug the unpackaged build instead (`npm start`, `npm run prod`), or make a test build with the fuse on. Renderer debugging (`--remote-debugging-port`, lesson 02) is a separate switch.

## 🧪 TRY IT
1. `npm run debug:brk`. No window appears. Attach with "Attach to main on port 9229" and step over the first lines of `main.js`. On which line does the window appear?
2. Set a breakpoint inside the `render-process-gone` handler in `main.js`, then click **Crash the page**. Look at `details` in VARIABLES.
3. In `chrome://inspect`'s Console for main, run `require('electron').BrowserWindow.getAllWindows()[0].webContents.openDevTools()`. You just ran code inside a live app, which is exactly why the fuse blocks `--inspect` in production.
