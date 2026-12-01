# Phase 6: Production Hardening & CI (Practical)

One small app, the **Perf Lab**, that makes performance problems visible and measurable: a startup timeline, the same heavy job run in 6 places with a live "is main responsive?" graph, and child windows written the leaky way and the clean way. Then the **checkpoint** applies it all to Angular Desk and adds a CI pipeline.

**For each lesson:** read `lessons/NN-*.md` → run the commands → compare the numbers → do the 🧪 TRY IT tasks.

## Setup
```powershell
cd C:\Learn_electron\Electron\Phase_6
npm install        # Electron 45.5 + playwright-core 1.65, from the local npm cache
npm start
```
Everything in Phase 6 was installed with `npm install --offline` from the local npm cache: **nothing was downloaded**. The GitHub Actions and Dependabot files are **templates** (`ci/github-actions/`). They do nothing until you copy them to `.github/` at the repo root and push (see lesson 04, including the cost note).

## Lessons
| # | Lesson | Run | You learn |
|---|---|---|---|
| 01 | [Startup](lessons/01-startup.md) | `measure-startup`, `start:slow` | Where startup time goes; lazy `require`; deferred work; `show: false` + `ready-to-show`; lazy Angular routes (and how much they really saved); medians, not single runs |
| 02 | [Keep main responsive](lessons/02-main-thread.md) | section 2 of the app | Why a busy main freezes the **whole** app; chunking vs `worker_threads` vs **`utilityProcess`** vs Web Worker, measured; `app.getAppMetrics()` |
| 03 | [Memory & leaks](lessons/03-memory-leaks.md) | `start:gc`, section 3 | References, listeners and timers that outlive windows; `Object has been destroyed`; `MaxListenersExceededWarning`; **leak tests** with the DevTools protocol; the **Zone.js** trap |
| 04 | [CI/CD](lessons/04-ci.md) | `npm run ci:local` | A GitHub Actions workflow for Windows/macOS/Linux, line by line: `npm ci`, caching, `xvfb-run`, secrets for signing, artifacts; the same pipeline run locally from a clean copy |
| 05 | [Upgrading Electron](lessons/05-upgrading-electron.md) | `electron:versions`, `try-electron` | Release cadence and support window; what's inside an Electron (Chromium/Node/V8); native modules; **rehearsing an upgrade** with the test suite; Dependabot |
| ✅ | [Checkpoint](lessons/06-checkpoint.md) | `checkpoint-angular`: `npm run test:all` | Angular Desk with lazy pages, a utility process, startup/responsiveness/leak tests and a CI pipeline |

## Layout
```
Phase_6/
├── perf-lab/                ← main.js, preload.js, renderer.js, index.html, child window, styles
│   ├── jobs/                ← primes.js (the heavy job) + worker-thread / utility-process / web-worker wrappers
│   └── heavy-module.js      ← a "big dependency" that takes 400 ms to require
├── tests/unit/              ← node:test
├── tests/e2e/               ← Playwright: startup, responsiveness and leaks as tests
├── scripts/                 ← measure-startup, ci-local, electron-versions, try-electron
├── ci/github-actions/       ← build.yml + dependabot.yml (templates)
├── lessons/                 ← 01–06
└── checkpoint-angular/      ← Angular Desk, Phase 6 edition (own package.json and node_modules)
```

## All commands
| Command | Does |
|---|---|
| `npm start` / `start:slow` / `start:gc` | Perf Lab: fast startup / 3 startup mistakes / with `--expose-gc` |
| `npm run measure-startup [-- N]` | N runs (default 5) of fast and slow startup, medians |
| `npm test` / `test:e2e` / `test:all` | Unit (8) / E2E (17) / both |
| `npm run ci:local [-- --skip-dist] [--keep]` | The CI pipeline for the checkpoint, in a clean temp copy, offline |
| `npm run electron:versions [-- <dir>…]` | Electron/Chromium/Node versions, shipped native modules, cached Electron versions |
| `npm run try-electron -- <version>` | All Perf Lab tests on another Electron version (offline: 44.4.3, 33.4.11) |
| `npm run checkpoint:test` | `npm run test:all` in `checkpoint-angular` |

## What's verified, and how
| Claim | Checked by |
|---|---|
| Startup marks, fast vs slow | `npm run measure-startup` (5 runs each), numbers in lesson 01 |
| Lazy routes: bundle sizes; chunk loaded on first visit | `ng build` before/after; E2E via `Debugger.scriptParsed` |
| The 6 job placements: same answer, different responsiveness | Perf Lab E2E (17 tests) + the table in lesson 02 |
| Leaky vs clean windows | E2E: references, listeners, timers, errors, `MaxListenersExceededWarning` |
| The leak test can catch a leak | Added a `document` listener leak on purpose → test failed (*8 → 18*); removed → passed |
| Checkpoint: utility process keeps main responsive | E2E: 4 MB analysis, worst main ping 5 ms |
| CI from a clean checkout | `npm run ci:local -- --skip-dist`: all steps green |
| The suite runs on other Electron versions | `try-electron` with 44.4.3 and 33.4.11: 25/25 tests each |
| **Not** checked | The installer step (`dist:ci`, last step of `ci:local`), held back to ask first; the macOS/Linux jobs; the workflow on GitHub; the utility process inside a **packaged** app |

## Gotchas found while building this phase
All real, on Windows 11, Node 26.8, Electron 45.5, Angular 22.3:

1. **Classic `<script>` files share one global scope**: two `const api` = *"Identifier 'api' has already been declared"* and the second script never runs. (02)
2. **`requestAnimationFrame`'s timestamp is the frame's planned time**: after a freeze the gap shows up one frame late. Measure with `performance.now()`. (02)
3. **`utilityProcess.fork({ serviceName })` appears as `name` in `getAppMetrics()`**; `serviceName` there is always `node.mojom.NodeService`. (02)
4. **`close()` only starts closing a window**: count windows after `'closed'`, not right after `close()`. (03)
5. **`getAllWindows()` looks fine while main still holds 10 destroyed windows.** Check your own references. (03)
6. **Zone.js hides listener leaks from DevTools** (`getEventListeners`, `Memory.getDOMCounters`): count `__zone_symbol__<event>false` lists instead. (03)
7. **Resource Timing doesn't record `file://` scripts**: use `Debugger.scriptParsed` to see which chunks loaded. (01, checkpoint)
8. **`ready-to-show` and `did-finish-load` come in either order.** (01)
9. **Electron 45's main runs Node 24, your terminal runs Node 26.** (05)
10. **npm 11 doesn't run install scripts by default**, so older Electron versions never fetch their binary. (05)
11. **Electron 33's `install.js` exits 0 without unzipping on Node 26**: old install tooling vs new Node. (05)
12. **Git Bash's GNU `tar` shadows Windows' `tar.exe`** and reads `C:` as a host name. (05)
13. **A CommonJS file that sets `module.exports` inside an `if` has no named exports for ESM `import { … }`.** (02)
14. **Lazy routes saved only 5%** of the initial bundle here: measure before you promise a speed-up. (01)

## Cleaning up
```powershell
Remove-Item -Recurse test-results, checkpoint-angular\test-results -ErrorAction SilentlyContinue
Remove-Item -Recurse "$env:APPDATA\Perf Lab"   # window/userData of the lab
# Test and CI runs delete their own temp folders (%TEMP%\perf-lab-*, desk6-e2e-*, ci-local-*, try-electron-*)
```

✅ **Phase 6 checkpoint:** *"Angular Desk starts within a time budget with lazy-loaded pages, runs heavy work off the main thread, passes a leak test, and a CI pipeline tests it from a clean checkout and builds its installer."* → [`lessons/06-checkpoint.md`](lessons/06-checkpoint.md)
