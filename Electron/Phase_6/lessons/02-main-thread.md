# Lesson 02: Keep the main process responsive

**Goal:** see, in numbers, why heavy work must not run in main, and know where to put it instead: chunked, a worker thread, a `utilityProcess`, or a Web Worker.

## Run
```powershell
npm start      # section 2: click each button; watch the graph and the spinner, try to drag the window
npm run test:e2e
```

## Why main is special
Main runs **one** JavaScript thread, and that thread also handles every window event, menu click, tray click, IPC message, dialog and timer. Block it for 2 s and **the whole app** is frozen for 2 s: windows can't be moved or resized, menus don't open, and every `invoke` from every page waits. The pages themselves keep animating (they're other processes), which makes the hang look even stranger to users.

The page pings main every 50 ms (`ipcMain.handle('ping')`). The graph shows how long each answer took: normally under 1 ms.

## The same job in 6 places (count the primes below 8,000,000)
Measured on this machine (Perf Lab, Electron 45.5):

| Where | Job ms | Worst main ping | Worst page frame | Verdict |
|---|---|---|---|---|
| **main: sync** `countPrimes()` in the IPC handler | 2081 | **2036 ms** | 83 | ❌ the whole app hangs |
| **main: chunked** slices of ~8 ms + `setImmediate` | 2172 | 11 | 17 | 🟡 responsive, but still competes with everything in main |
| **worker thread** `new Worker()` in main | 2186 | 1 | 17 | ✅ |
| **utilityProcess** `utilityProcess.fork()` | 2176 | 1 | 17 | ✅ separate process |
| **page: Web Worker** `new Worker()` in the page | 2558 | 4 | 17 | ✅ main never even sees it |
| **page: sync** in `renderer.js` | 2504 | 11 | **2467 ms** | ❌ the page freezes (main is fine) |

The job takes about the same time everywhere. **What changes is who has to wait.**

## Which one to choose
| Option | What it is | Use it for | Watch out |
|---|---|---|---|
| **Chunked** (`countPrimesChunked`) | Do a slice, `await setImmediate`, repeat | Medium jobs you can't easily move; quick fix | Slower overall; every slice still delays main by its length |
| **`worker_threads`** | A thread in main's process, own V8 heap, full Node API | CPU work with Node APIs (hashing, parsing, compression) | Same process as main: a *native* crash in it (e.g. a buggy native module) takes main down too. (A JS error or `process.exit()` only ends the worker.) No Electron APIs inside |
| **`utilityProcess`** | A separate OS process managed by Electron (`process.parentPort` to talk) | Long or risky work: native modules, big parsers, anything that might crash or leak | Start-up cost (~tens of ms); messages are copied between processes. **Electron's recommended way** |
| **Web Worker** (page) | A thread in the renderer, web APIs only | Work the page needs: filtering big lists, image processing, client-side search | No Node, no Electron; data must be sent in |
| ~~`child_process.fork`~~ | Plain Node child | Running other programs | With Phase 4's `runAsNode: false` fuse it can't use your Electron exe as Node: use `utilityProcess` |

## How each one talks back (all in `perf-lab/`)
```js
// worker thread (main.js → jobs/worker-thread.js)
const worker = new Worker(path.join(__dirname, 'jobs', 'worker-thread.js'), { workerData: { limit } });
worker.on('message', (msg) => …);                      // in the worker: parentPort.postMessage(…)

// utilityProcess (main.js → jobs/utility-process.js)
const child = utilityProcess.fork(path.join(__dirname, 'jobs', 'utility-process.js'), [], { serviceName: 'Perf Lab prime counter' });
child.postMessage({ type: 'start', limit });
child.on('message', (msg) => …);                       // in the child: process.parentPort.postMessage(…)

// Web Worker (renderer.js → jobs/web-worker.js)
const worker = new Worker('jobs/web-worker.js');       // CSP needs worker-src 'self'
worker.onmessage = ({ data }) => …;                    // in the worker: importScripts('primes.js'); self.postMessage(…)
```
Progress works the same way everywhere: post `{ type: 'progress', done }` messages, update the bar.

## Seeing processes: `app.getAppMetrics()`
Section 4 lists every process with its CPU and memory once a second: Browser (= main), GPU, Tab (your page), Utility (the network service, and **your** utility process while it runs). Click *utilityProcess* and watch a new `Utility` row appear with its own pid and ~100% CPU.

## Gotchas found while building this
1. **The `serviceName` you pass to `utilityProcess.fork()` shows up as `name` in `getAppMetrics()`.** Its `serviceName` field is Electron's internal `node.mojom.NodeService` for every utility process. The first E2E test looked at the wrong field.
2. **Classic `<script>` files share one global scope.** `jobs/primes.js` declared `const api`, and so did `renderer.js`: *"Identifier 'api' has already been declared"*, and nothing in `renderer.js` ran. That's one reason Angular's bundler (modules) is nicer.
3. **`requestAnimationFrame`'s timestamp is when the frame was *planned*.** After a freeze, the first frame still carried a pre-freeze timestamp, so the gap showed up one frame late. The spinner now uses `performance.now()`. (The E2E test caught it: *"worst frame only 17 ms"*.)
4. **A CSS animation is not proof the page is responsive.** CSS transforms can run on the compositor thread while JavaScript is blocked. The spinner is turned by JavaScript on purpose.
5. **A file used by Node *and* the browser needs care** (`primes.js`): `module.exports` inside an `if`, so Node's ESM import can't see named exports (*"Named export 'countPrimes' not found"*). The tests use a default import.

## 🧪 TRY IT
1. Click **main: sync**, then immediately try to move the window, open the View menu, and click *Refresh* in section 3. Then do the same with **utilityProcess**.
2. Make **main: chunked** worse: change `sliceMs` from 8 to 200. What happens to the ping graph? To the total job time?
3. Make the utility process crash: add `if (data.limit > 9_000_000) process.crash()` to `jobs/utility-process.js` and run with N = 10,000,000. Does main survive? What does the page show? Now do the same in `worker-thread.js` with `process.exit(1)`.
4. Keep one utility process alive and send it several jobs instead of forking per job. When is that worth it?
